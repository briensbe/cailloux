# Proposal

## Why

Le bac commun de Cailloux fonctionne bien comme zone de dépôt rapide en bas d'écran pour glisser quelques cailloux dans les vases, mais devient vite insuffisant dès qu'il contient des dizaines de projets à cadrer et arbitrer : aucune notion de priorité, métadonnées figées en lecture seule, aucun filtrage, aucun regroupement par critère ou taille, et très peu d'espace vertical. Ajouter un véritable mode **Backlog** de raffinage, avec priorités, tailles T-shirt en miroir des cailloux et catégories éditables, permet de préparer et prioriser le portefeuille dans Cailloux sans alourdir les vues de planification existantes (`Vases` et `Étagère`).

## What Changes

- **Priorité sur les projets** : introduire un niveau de priorité discret optionnel sur `Project` (`Critique`, `Haute`, `Normale`, `Basse`, ou `Non définie` par défaut), persistant lors des déplacements entre bac commun, bacs d'équipe et vases, sans rompre les sauvegardes `cailloux.state.v2`.
- **Correspondance Tailles Cailloux / T-shirt** : associer les 4 paliers existants de taille à leur équivalent agile (`XL · Gros caillou` >= 60 j/h, `L · Caillou` 20–59 j/h, `M · Gravier` 5–19 j/h, `S · Sable` < 5 j/h) dans le Backlog, l'Inspecteur, la création de projet et la légende.
- **Métadonnées / catégories éditables et extensibles** : unifier les catégories supplémentaires sur `Project.meta` (`Clé -> Valeur`), désormais créables, modifiables et supprimables sur tout projet (créé à la main ou importé) avec auto-complétion des clés et valeurs existantes dans le planning.
- **Nouveau mode plein écran « Backlog »** : ajouter un 3e mode dans la barre d'outils (`Vases | Étagère | Backlog`) avec barre d'outils épurée (`Période`, `Undo/Redo`, `Importer…`, `+ Caillou`), dépôt de fichiers `.xlsx`/`.json` sur la vue, et masquage du dock du bas dans ce mode :
  - **Périmètre rapide** : `Bac commun` par défaut, basculable sur `En attente` (commun + bacs d'équipe) ou `Tous les projets` (y compris posés).
  - **Deux dispositions** : `Liste` (bandes horizontales pliables) et `Colonnes` (board avec **swimlanes horizontales optionnelles** façon Jira, colonnes vides affichées sur les critères à référentiel connu, et bouton `+ Nouvelle valeur` pour les métadonnées).
  - **Groupement dynamique** par Priorité, Taille (`XL/L/M/S`), Pierre, Équipe/Placement ou n'importe quelle clé de métadonnée (avec groupe `Non renseigné`), chaque en-tête affichant `N projets · X j/h` et la vue comparant la charge à la capacité restante de la période.
  - **Recherche, filtres combinables, tris et champs affichés** : recherche sur nom et métadonnées, filtres multi-critères (`ET` entre critères, `OU` dans un critère), tri configurable avec départage par charge décroissante, sélecteur des métadonnées affichées (dédoublonné avec les axes de groupement), le tout persisté dans `ViewService` hors historique `Ctrl+Z`.
  - **Raffinage direct & lot** : édition en ligne de la priorité (1 clic) et de la charge (j/h), glisser-déposer entre groupes (y compris multi-sélection ; attribution vers le bac d'attente d'une équipe lors d'un groupement par équipe ; taille non déposable), et actions de lot étendues (`Priorité`, `Catégorie`, `Placer dans vase`, `Bac d'attente`, `Bac commun`, `Supprimer`) en une transaction `Ctrl+Z`.
- **Intégration douce dans l'existant** :
  - **Dock du bas** (en modes `Vases` et `Étagère`) : bouton d'accès rapide « Backlog », tri `Priorité -> Charge décroissante` (**BREAKING** par rapport à l'ancienne règle interdisant la priorisation), et discret badge de priorité sur les gélules priorisées.
  - **Briques dans Vases et Étagère** : discret badge de priorité dans les Vases (quand définie) ; mention de la priorité dans l'infobulle au survol sur l'Étagère miniature.
  - **Inspecteur et « Nouveau caillou »** : sélecteur de priorité dans les deux ; section métadonnées toujours accessible et éditable dans l'Inspecteur.
  - **Import Excel** : reconnaissance automatique d'une colonne `Priorité` / `Priority` vers le champ `priority` (sans la dupliquer dans `meta`).
  - **Jeu de démo & Glossaire** : enrichir `demoState()` avec 5–6 projets au bac commun, des priorités et 2 métadonnées (`Domaine`, `Statut`) ; mettre à jour `GLOSSARY.md` pour assumer le terme « Backlog » et documenter priorité, tailles T-shirt et métadonnées éditables.

## Capabilities

### New Capabilities
- `backlog`: Vue plein écran de raffinage du backlog (périmètre configurable, dispositions Liste et Colonnes avec swimlanes optionnelles, groupement par critères natifs, tailles Caillou/T-shirt et métadonnées, recherche, filtres multi-critères, tris, champs affichés, édition rapide, glisser-déposer inter-groupes, actions de lot et indicateurs de capacité).

### Modified Capabilities
- `bac-commun`: Lever l'interdiction de priorisation au profit d'un tri Priorité -> Charge dans le dock, afficher la priorité sur les briques priorisées, masquer le dock en mode Backlog et proposer un accès direct vers le mode Backlog.
- `import-projets`: Interpréter automatiquement la colonne `Priorité` lors d'un import Excel (sans doublon dans `meta`) et permettre la création, modification et suppression des métadonnées sur tout projet dans l'Inspecteur.
- `etagere`: Étendre le sélecteur de modes d'affichage aux 3 vues (`Vases`, `Étagère`, `Backlog`) et afficher la priorité au survol des briques miniatures lorsqu'elle est définie.

## Impact

- **Domaine (`src/app/domain/`)** : `model.ts` (`Priority`, `PRIORITIES`, `StoneSize`, `stoneSize`), nouveau module `backlog.ts` (+ `backlog.spec.ts`), `import.ts` (+ `import.spec.ts`), `demo.ts` (+ `demo.spec.ts`).
- **État (`src/app/state/`)** : `planning.store.ts` (+ `planning.store.spec.ts` — actions unitaires et de lot sur priorité, métadonnées et dépôt inter-groupes), `view.service.ts` (`ViewMode` étendu et état visuel persisté du Backlog).
- **Interface (`src/app/ui/` et `src/app/app.*`)** : nouveaux composants `ui/backlog/`, `ui/backlog/backlog-list/`, `ui/backlog/backlog-board/` ; mises à jour ciblées de `app.ts`/`app.html`/`app.scss`, `ui/dock/`, `ui/brick/`, `ui/etagere/`, `ui/inspector/`, `ui/project-dialog/`.
- **Documentation** : `GLOSSARY.md`, `CLAUDE.md` (si utile pour les nouveaux invariants de `meta` et `priority`).
