# Design

## Context

Voir `proposal.md` pour la motivation et les capacités visées. Cailloux suit une architecture stricte en trois couches (`ui -> state -> domain`) sans backend :

- `domain/` porte toute la logique métier pure (seule couche testée par Vitest avec `io/`).
- `PlanningStore` (`src/app/state/planning.store.ts`) est la source de vérité immuable, sauvegardée dans `localStorage` (`cailloux.state.v2`), avec historique `Ctrl+Z` / `Ctrl+Y` de 80 états.
- `ViewService` (`src/app/state/view.service.ts`) porte l'état purement visuel (`cailloux.view.v1`), hors historique d'annulation.
- `DragService` (`src/app/state/drag.service.ts`) gère le glisser-déposer par Pointer Events spécifiquement pour la géométrie des vases (`Occupancy`, aimantation, FLIP).
- Les budgets de production Angular (`angular.json`) fixent un avertissement à **12 kB de style par composant** (erreur à 20 kB).

## Goals / Non-Goals

**Goals:**
- Porter 100 % des règles de filtrage, recherche, tri, groupement 1D/2D, catalogue de métadonnées, tailles Cailloux/T-shirt et parsing de priorité dans `domain/`, couvertes par des tests unitaires Vitest.
- Garder les vues `Vases` et `Étagère` et leur moteur `DragService` intacts, sans régression de géométrie ni de performance.
- Assurer une rétrocompatibilité totale avec les sauvegardes `cailloux.state.v2` et `cailloux.view.v1` existantes.
- Rendre toutes les actions de raffinage (unitaires, glisser-déposer inter-groupes et actions de lot) atomiques et annulables en un seul `Ctrl+Z`.
- Respecter largement le budget CSS par composant en découpant la vue Backlog en sous-composants cohésifs.

**Non-Goals:**
- Introduire un rang de priorité manuel ordonné par glisser-déposer intra-groupe (le tri au sein d'un groupe reste piloté par les critères de tri).
- Créer un écran d'administration de référentiel fixe de catégories (la création reste à la volée avec auto-complétion).
- Ajouter un gestionnaire de vues enregistrées / presets nommés en v1.
- Modifier le moteur d'aimantation ou de placement géométrique dans les vases.

## Decisions

### 1. Modèle de données dans `domain/model.ts`
- **Choix** :
  - Ajouter `export const PRIORITIES = ['critical', 'high', 'normal', 'low'] as const; export type Priority = (typeof PRIORITIES)[number];` avec un dictionnaire `PRIORITY_META` (libellé français, rang numérique, couleur/ton CSS, abréviation courte).
  - Ajouter `priority?: Priority` sur `Project` (`undefined` = `Non définie`).
  - Étendre la notion de taille avec `STONE_SIZES = ['xl', 'l', 'm', 's'] as const`, `StoneSize`, et `stoneSize(charge)` retournant `{ id, tshirt, label, min, max }` (`XL · Gros caillou >= 60`, `L · Caillou 20-59`, `M · Gravier 5-19`, `S · Sable < 5`), tout en conservant `stoneKind(charge)` comme façade rétrocompatible.
  - Conserver `meta?: Record<string, string>` sur `Project` comme unique support des métadonnées importées et des catégories ajoutées à la main.
- **Alternatives écartées** :
  - Stocker `priority: Priority | null` obligatoire → imposerait une migration de tous les états/fixtures existants alors que `priority?: Priority` est nativement rétrocompatible.
  - Créer un champ séparé `categories` ou `tags[]` → dupliquerait les critères de groupement face aux colonnes Excel et casserait la partition disjointe des charges par groupe (un projet multi-tag serait compté deux fois).

### 2. Nouveau module pur `domain/backlog.ts`
- **Choix** : Centraliser dans `src/app/domain/backlog.ts` toutes les fonctions pures du Backlog :
  - `compareByPriorityThenCharge(a, b)` : réutilisée par le Dock, les bacs d'équipe (`Reservoir`) et le Backlog comme ordre par défaut.
  - `parsePriority(raw: string): Priority | null` : normalise par `headerKey` (`critique`/`p1`/`1`/`urgente` -> `critical`, `haute`/`p2`/`2`/`high` -> `high`, `normale`/`moyenne`/`p3`/`3`/`normal`/`medium` -> `normal`, `basse`/`faible`/`p4`/`4`/`low` -> `low`). Utilisée par `import.ts`.
  - `extractMetaCatalog(projects)` : recense les clés existantes (dédoublonnées via `headerKey`, en conservant la graphie canonique la plus fréquente/première rencontrée) et la liste triée de leurs valeurs connues pour l'auto-complétion, les filtres et les colonnes du board.
  - `filterBacklogProjects(projects, teams, query)` : applique périmètre (`common` | `waiting` | `all`), recherche texte (nom + valeurs `meta`), et filtres combinables (`ET` entre critères, `OU` dans un critère, gestion explicite du marqueur `EMPTY_VALUE` pour « Non renseigné »).
  - `sortBacklogProjects(projects, sort)` : tri principal (`priority` | `charge` | `weeks` | `name` | `{ meta: key }`, `asc` | `desc`) avec tie-breaker déterministe (`charge` décroissante puis `name` `fr-FR`).
  - `groupBacklog1D(projects, teams, groupBy, extraValues)` et `groupBacklog2D(projects, teams, colBy, laneBy, extraColValues)` : construisent les groupes (avec colonnes vides garanties pour les critères à référentiel connu : Priorité, Taille, Équipe, Pierre ; et injection des colonnes temporaires créées par `+ Nouvelle valeur` sur une métadonnée), ainsi que `count`, `charge` et `fits` face à la capacité restante de la période.
  - `resolveGroupDropPatch(project, target)` : calcule le patch métier d'un dépôt sur un groupe 1D ou une cellule 2D (Priorité, Pierre, Métadonnée, ou `teamId` vers le bac d'attente sans dates ; retourne `null` si l'axe est `size`).
- **Alternative écartée** : Disperser ces calculs dans les `computed()` des composants UI → impossible à tester par Vitest (`pnpm test` ne teste que `domain/` et `io/`).

### 3. Mutations atomiques dans `PlanningStore` et normalisation des clés `meta`
- **Choix** : Ajouter dans `PlanningStore` des méthodes dédiées passant par un seul `commit()` (donc un seul `Ctrl+Z`, sortie tôt si aucun changement) :
  - `setProjectPriority(id, priority)` / `setProjectsPriority(ids, priority)`
  - `setProjectMeta(id, key, value)` / `removeProjectMeta(id, key)` / `setProjectsMeta(ids, key, value)` / `removeProjectsMeta(ids, key)` : nettoie la clé/valeur (`trim()`), résout une éventuelle clé équivalente existante dans le planning via `headerKey` pour éviter `domaine` vs `Domaine`, supprime la clé si valeur vide, et retire la propriété `meta` si l'objet devient vide.
  - `applyBacklogDrop(ids, patch)` : applique en une transaction les mises à jour issues d'un glisser-déposer inter-groupes (y compris un changement combiné 2 axes, ou une attribution d'équipe qui envoie les projets au bac d'attente de l'équipe cible via `fitToTeam` avec `start: null, row: null`, ou au bac commun avec `teamId: null, start: null, row: null`, avec toast + bouton `Annuler`).
- **Alternative écartée** : Multiplier les appels élémentaires `updateProject` en boucle depuis l'UI → créerait autant d'entrées dans `past` et casserait l'annulation en un seul `Ctrl+Z`.

### 4. État visuel du Backlog dans `ViewService` (`cailloux.view.v1`)
- **Choix** :
  - Étendre `ViewMode` en `'vases' | 'etagere' | 'backlog'`.
  - Ajouter un objet `backlog: BacklogViewState` dans `StoredView` (périmètre, disposition `list` | `board`, `groupBy`, `swimlaneBy`, `sort`, `search`, `filters`, `visibleMetaKeys`, `collapsedGroups`).
  - Dans `readView()`, fusionner défensivement avec des valeurs par défaut sûres (si `visibleMetaKeys === null`, initialiser automatiquement sur `['Statut']` dès que cette clé existe).
  - En mode `backlog`, `setMode('backlog')` referme les dialogues ouverts et l'Inspecteur (comme pour `etagere`), mais conserve les raccourcis globaux cohérents (`Ctrl+Z/Y`, `Échap`, `Entrée`, `Suppr`) tout en désactivant `nudge` fléché sur les projets non posés (déjà ignoré par `store.nudge` quand `windowRect` est `null`).

### 5. Extraction d'un service partagé d'import de fichiers (`FileImportService`)
- **Choix** : Extraire la lecture et validation des fichiers `.xlsx` et `.json` actuellement privées dans `Dock` (`open`, `openPlanning`) vers `src/app/state/file-import.service.ts` (injectant `ViewService` et `ToastService`). `Dock` (mode Vases) et `Backlog` (mode Backlog) appellent tous deux `fileImport.open(file)` pour le bouton « Importer… » et le dépôt de fichier natif.
- **Alternative écartée** : Dupliquer la logique de lecture XLSX/JSON dans `Backlog` ou garder un `<app-dock>` caché dans le DOM.

### 6. Glisser-déposer inter-groupes local au Backlog (Pointer Events)
- **Choix** : Ne pas modifier `DragService` (qui reste dédié aux vases et à l'Étagère). Implémenter un petit mécanisme de glisser-déposer par **Pointer Events** propre au Backlog (`BacklogDrag` local au composant `backlog` / `backlog-board`) ciblant les zones `[data-backlog-drop]` (colonnes, cellules de swimlane, en-têtes de bande en mode Liste) avec une carte fantôme légère suivant le curseur et mise en évidence de la cible.
- **Raison** : L'usage de Pointer Events garantit l'absence totale d'interférence avec les événements natifs `dragover`/`drop` utilisés pour le dépôt de fichiers `.xlsx` / `.json` sur la vue Backlog, et fonctionne de façon homogène avec le reste de l'application (`DragService`, `lasso.ts`).

### 7. Découpage UI et maîtrise du budget CSS (<= 12 kB / composant)
- **Choix** : Structurer la vue Backlog en 3 composants standalone (`OnPush`, HTML/SCSS/TS séparés) :
  - `src/app/ui/backlog/` (`Backlog`) : barre de contrôle (périmètre, disposition, recherche, groupement, swimlanes, tri, filtres, champs affichés), bilan de capacité, dépôt de fichiers, barre d'actions de lot (réutilisant le même vocabulaire et style que le dock), coordination du drag inter-groupes.
  - `src/app/ui/backlog/backlog-list/` (`BacklogList`) : sections horizontales pliables, lignes denses, édition en ligne de la priorité (popover natif `popover="auto"` ou menu léger) et de la charge (`input[type="number"]` validé au `change`/`Enter`).
  - `src/app/ui/backlog/backlog-board/` (`BacklogBoard`) : colonnes verticales, swimlanes horizontales optionnelles, colonnes vides, bouton `+ Nouvelle valeur` sur les métadonnées, cartes compactes avec édition rapide priorité/charge et zones de dépôt.
- **Raison** : Maintient chaque feuille de style largement sous les 12 kB, clarifie les responsabilités et suit le pattern `popover="auto"` déjà utilisé dans `etagere.html`.

### 8. Import Excel de la colonne `Priorité`
- **Choix** : Dans `domain/import.ts`, détecter `priorityCol` (`headerKey(h)` parmi `'priorite'`, `'priority'`), exclure `priorityCol` de `metaColumns()` (pour éviter un doublon entre le critère natif `Priorité` et une métadonnée `Priorité`), parser chaque ligne via `parsePriority()`, exposer `priority: Priority | null` sur `ImportLine` et `ImportDraft`, et le transmettre dans `PlanningStore.importProjects()`.
- **Impact sur `planning-review.ts` (JSON)** : les projets existants conservent leur `priority` et leurs catégories `meta` ajoutées manuellement ; seules les clés présentes dans le JSON remplacent leur homonyme (comportement déjà en place).

## Risks / Trade-offs

- **Performance avec 150+ projets en vue Colonnes × Swimlanes** → Tous les calculs passent par des `computed()` mémorisés dans Angular `OnPush`, les clés `@for (...; track ...)` sont stables (`p.id`, `group.key`), et la vue Liste reste la disposition par défaut pour les gros volumes.
- **Édition en ligne de la charge sur un projet déjà posé** (quand périmètre = `Tous les projets`) → Utiliser systématiquement `store.reshapeProject(id, withCharge(p, value))` pour garantir les mêmes règles d'aimantation / sortie au bac avec toast que dans l'Inspecteur.
- **Collision entre la clé `Statut` par défaut et des plannings sans `Statut`** → Si `visibleMetaKeys` n'a pas encore été personnalisé par l'utilisateur (`null`), calculer dynamiquement `['Statut']` uniquement si cette clé existe dans le catalogue courant, sinon `[]`.
- **Budget CSS sur `backlog.scss` / `inspector.scss`** → Vérifier `pnpm build` en fin d'implémentation pour s'assurer qu'aucun composant ne dépasse 12 kB.

## Migration Plan

- **État (`cailloux.state.v2`)** : Aucun changement de clé ni migration destructive nécessaire. Les projets existants sans champ `priority` sont interprétés comme `Non définie`.
- **Préférences d'affichage (`cailloux.view.v1`)** : `readView()` fusionne les champs stockés avec le fallback incluant le bloc `backlog` par défaut et accepte `'backlog'` comme `ViewMode` valide.
- **Rollback** : L'absence d'impact sur les schémas existants permet de revenir en arrière sans perte de données utilisateur.
