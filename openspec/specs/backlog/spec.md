# backlog Specification

## Purpose

Fournir un mode plein écran dédié au raffinage du backlog de projets dans Cailloux : priorisation, catégorisation libre par métadonnées, groupement en liste ou en colonnes avec swimlanes, filtrage, tri, édition rapide et actions de lot, tout en comparant la charge à la capacité restante de la période.

## Requirements

### Requirement: Mode Backlog plein écran

L'utilisateur MUST pouvoir basculer vers le mode « Backlog » depuis la barre d'outils (`Vases | Étagère | Backlog`). Ce mode MUST afficher une barre d'outils épurée (mode, période, annuler/rétablir, `Importer…`, `+ Caillou`) sans contrôles de fenêtre ni de zoom. Déposer un fichier `.xlsx` ou `.json` sur la vue Backlog MUST ouvrir l'aperçu d'import correspondant.

#### Scenario: Ouverture du mode Backlog
- **GIVEN** le mode Vases affiché
- **WHEN** l'utilisateur choisit « Backlog » dans la barre d'outils
- **THEN** la vue Backlog plein écran s'affiche, les contrôles de fenêtre et de zoom sont masqués, et la période d'analyse reste accessible

#### Scenario: Import par dépôt sur le Backlog
- **GIVEN** le mode Backlog affiché
- **WHEN** l'utilisateur dépose un fichier `.xlsx` sur la vue Backlog
- **THEN** l'aperçu d'import s'ouvre avec les lignes du fichier

### Requirement: Sélecteur de périmètre du Backlog

La vue Backlog MUST s'ouvrir par défaut sur le bac commun (projets sans équipe). L'utilisateur MUST pouvoir changer le périmètre affiché en un clic entre « Bac commun », « En attente » (bac commun et bacs d'équipe) et « Tous les projets » (incluant les projets posés dans un vase).

#### Scenario: Périmètre par défaut
- **GIVEN** 5 projets dans le bac commun, 2 dans le bac de Galets et 8 posés dans les vases
- **WHEN** l'utilisateur ouvre le mode Backlog pour la première fois
- **THEN** seuls les 5 projets du bac commun sont affichés

#### Scenario: Passer à tous les projets
- **GIVEN** le mode Backlog sur le périmètre « Bac commun »
- **WHEN** l'utilisateur sélectionne le périmètre « Tous les projets »
- **THEN** les projets du bac commun, des bacs d'équipe et des vases sont affichés avec l'indication de leur équipe et de leur état

### Requirement: Priorité d'un projet

Tout projet MUST pouvoir porter une priorité discrète parmi quatre niveaux nommés : `Critique`, `Haute`, `Normale`, `Basse`, ou rester `Non définie` par défaut. La priorité MUST être conservée lorsque le projet change d'équipe, entre dans un vase, revient au bac commun, ou après un rechargement de la page, et sa modification MUST être annulable avec `Ctrl+Z`. Un planning sauvegardé avant l'ajout des priorités MUST se recharger sans perte avec des projets à priorité `Non définie`.

#### Scenario: Priorité conservée lors du placement
- **GIVEN** un projet « Portail partenaires » de priorité `Critique` dans le bac commun
- **WHEN** l'utilisateur le pose dans le vase de Galets puis recharge la page
- **THEN** le projet conserve sa priorité `Critique`

#### Scenario: Ancienne sauvegarde sans priorité
- **GIVEN** un planning sauvegardé avant l'introduction des priorités
- **WHEN** l'utilisateur ouvre l'application
- **THEN** tous ses projets se chargent normalement avec une priorité `Non définie`

### Requirement: Tailles de cailloux et équivalences T-shirt

Le système MUST associer chaque palier de charge à son équivalence T-shirt : `XL · Gros caillou` (>= 60 j/h), `L · Caillou` (20 à 59 j/h), `M · Gravier` (5 à 19 j/h) et `S · Sable` (< 5 j/h). Cette correspondance MUST être affichée dans le Backlog, dans l'Inspecteur et dans la fenêtre « Nouveau caillou ».

#### Scenario: Affichage de la taille T-shirt
- **GIVEN** un projet de 40 j/h
- **WHEN** l'utilisateur le consulte dans le Backlog ou dans l'Inspecteur
- **THEN** sa taille indique `L` et `Caillou`

### Requirement: Dispositions Liste et Colonnes avec swimlanes

La vue Backlog MUST proposer deux dispositions : une vue « Liste » par défaut affichant les projets en bandes horizontales pliables par groupe, et une vue « Colonnes » (board) affichant les groupes en colonnes côte à côte dès qu'un critère de groupement est sélectionné. En vue Colonnes, l'utilisateur MUST pouvoir choisir un second axe optionnel « Swimlanes » (`Aucune` par défaut) pour croiser les colonnes avec des bandes horizontales.

#### Scenario: Bascule vers la vue Colonnes avec swimlanes
- **GIVEN** la vue Backlog groupée par « Priorité » en disposition Liste
- **WHEN** l'utilisateur passe en disposition « Colonnes » et choisit « Taille » comme swimlanes
- **THEN** les projets sont répartis dans une matrice croisant les colonnes de priorité et les bandes horizontales `XL`, `L`, `M` et `S`

#### Scenario: Replier une bande en vue Liste
- **GIVEN** la vue Liste groupée par « Priorité » avec 4 projets dans le groupe `Haute`
- **WHEN** l'utilisateur replie l'en-tête du groupe `Haute`
- **THEN** ses 4 lignes sont masquées tandis que l'en-tête conserve son compteur et sa charge totale

### Requirement: Critères de groupement et colonnes vides

Le Backlog MUST permettre de grouper par `Aucun` (en Liste), `Priorité`, `Taille`, `Pierre`, `Équipe` ou toute clé de métadonnée (avec un groupe `Non renseigné`). En vue Colonnes, les colonnes vides des critères connus (Priorité, Taille, Pierre, Équipe) MUST rester affichées, et un groupement par métadonnée MUST proposer un bouton `+ Nouvelle valeur` pour créer une colonne à la volée.

#### Scenario: Colonnes de priorité vides visibles
- **GIVEN** un bac commun ne contenant que des projets sans priorité
- **WHEN** l'utilisateur passe en vue Colonnes groupée par « Priorité »
- **THEN** les colonnes `Critique`, `Haute`, `Normale`, `Basse` et `Non définie` sont toutes affichées

#### Scenario: Nouvelle colonne de métadonnée à la volée
- **GIVEN** la vue Colonnes groupée par la métadonnée `Domaine` (valeurs existantes : `CRM`, `Mobile`)
- **WHEN** l'utilisateur clique sur `+ Nouvelle valeur` et saisit `Finance`
- **THEN** une colonne `Finance` apparaît en bout de board et accepte le dépôt de projets

### Requirement: Recherche et filtres multi-critères

La vue Backlog MUST proposer une recherche texte instantanée portant sur le nom des projets et sur toutes leurs valeurs de métadonnées. Elle MUST aussi proposer des filtres combinables (`ET` entre critères différents, `OU` entre plusieurs valeurs d'un même critère) sur `Priorité`, `Taille`, `Pierre`, `Équipe`, et sur toute clé de métadonnée présente (y compris la valeur `Non renseigné`), ainsi qu'une action pour réinitialiser les filtres.

#### Scenario: Recherche dans une métadonnée
- **GIVEN** un projet « Offre crypto » dont la métadonnée `Code Projet` vaut `2026_002`
- **WHEN** l'utilisateur saisit `2026_002` dans la recherche du Backlog
- **THEN** « Offre crypto » reste affiché et les projets ne correspondant pas sont masqués

#### Scenario: Combinaison de filtres
- **GIVEN** des projets de priorités et domaines variés
- **WHEN** l'utilisateur filtre sur Priorité = `Critique` ou `Haute`, et Domaine = `CRM`
- **THEN** seuls les projets du domaine `CRM` dont la priorité est `Critique` ou `Haute` sont affichés

### Requirement: Tri des projets dans le Backlog

L'utilisateur MUST pouvoir trier les projets du Backlog (à plat ou à l'intérieur de chaque groupe) par `Priorité`, `Charge`, `Durée`, `Nom` ou valeur d'une métadonnée choisie, en ordre croissant ou décroissant. En cas d'égalité sur le critère principal, le système MUST départager les projets par charge décroissante puis par nom.

#### Scenario: Tri par priorité puis gros cailloux d'abord
- **GIVEN** deux projets de priorité `Haute` portant 20 j/h et 80 j/h, et un projet `Critique` de 15 j/h
- **WHEN** le Backlog est trié par priorité décroissante
- **THEN** le projet `Critique` (15 j/h) apparaît en premier, suivi du projet `Haute` de 80 j/h puis de celui de 20 j/h

### Requirement: Champs de métadonnées affichés

La vue Backlog MUST proposer un sélecteur « Champs affichés » permettant de choisir quelles clés de métadonnées apparaissent sur les lignes ou cartes de projet. Par défaut, la clé `Statut` MUST être sélectionnée si elle existe dans le planning. Toute clé déjà utilisée comme axe de groupement ou de swimlane MUST être masquée automatiquement sur les cartes afin d'éviter la redondance.

#### Scenario: Masquage de la métadonnée servant au groupement
- **GIVEN** `Statut` et `Domaine` cochés dans « Champs affichés »
- **WHEN** l'utilisateur groupe le Backlog par `Domaine`
- **THEN** chaque carte affiche son badge `Statut` et masque le badge `Domaine`

### Requirement: Persistance de l'état d'affichage du Backlog

Le périmètre, la disposition, le groupement, les swimlanes, la recherche, les filtres, le tri et les champs affichés du Backlog MUST être retenus dans les préférences d'affichage entre deux visites et MUST NOT entrer dans l'historique d'annulation (`Ctrl+Z`).

#### Scenario: Préférences retenues hors Ctrl+Z
- **GIVEN** l'utilisateur a groupé le Backlog par `Priorité` en vue Colonnes
- **WHEN** il appuie sur `Ctrl+Z` puis recharge la page
- **THEN** le mode Colonnes groupé par `Priorité` est conservé et `Ctrl+Z` n'annule pas ce réglage d'affichage

### Requirement: Indicateurs de charge et de capacité par groupe

Chaque en-tête de groupe (bande ou colonne) MUST afficher le nombre de projets et la charge totale en j/h qu'il contient. La vue Backlog MUST afficher le total de projets et de charge correspondant aux filtres actifs et indiquer si cette charge tiendrait dans la capacité restante de toutes les équipes sur la période sélectionnée.

#### Scenario: Somme d'un groupe et bilan capacité
- **GIVEN** une capacité restante globale de 150 j/h sur la période et un groupe `Critique` contenant deux projets de 90 j/h et 40 j/h
- **THEN** l'en-tête du groupe `Critique` indique `2 projets · 130 j/h` et le bilan global indique que les projets affichés tiendraient dans la capacité restante

### Requirement: Édition rapide dans le Backlog

Dans le Backlog, l'utilisateur MUST pouvoir modifier la priorité d'un projet en un clic sur son indicateur et modifier sa charge (en j/h) directement en ligne en appliquant les mêmes règles de forme que l'Inspecteur. Un double-clic sur un projet ou la touche `Entrée` sur un projet sélectionné MUST ouvrir l'Inspecteur. La fenêtre « Nouveau caillou » MUST proposer un sélecteur de priorité optionnel (`Non définie` par défaut).

#### Scenario: Édition rapide de la charge en ligne
- **GIVEN** un projet du bac commun à charge fixe de 20 j/h (1 personne × 4 semaines)
- **WHEN** l'utilisateur saisit `40` dans le champ de charge en ligne du Backlog
- **THEN** le projet passe à 40 j/h (1 personne × 8 semaines), le total du groupe se met à jour et `Ctrl+Z` annule la modification

#### Scenario: Changement de priorité en un clic
- **GIVEN** un projet sans priorité dans le Backlog
- **WHEN** l'utilisateur clique sur son badge de priorité et choisit `Haute`
- **THEN** le projet passe en priorité `Haute` et rejoint immédiatement le groupe `Haute` si le Backlog est groupé par priorité

### Requirement: Glisser-déposer inter-groupes dans le Backlog

Glisser un projet ou une multi-sélection d'un groupe à un autre MUST mettre à jour la valeur du ou des axes actifs (Priorité, Pierre, Métadonnée) en un seul `Ctrl+Z`. Sur le critère `Équipe`, le dépôt MUST envoyer le projet au bac d'attente de l'équipe cible sans dates (ou au bac commun). Le groupement par `Taille` MUST NOT accepter le dépôt.

#### Scenario: Re-prioriser et recatégoriser sur une matrice 2 axes
- **GIVEN** la vue Colonnes groupée par `Priorité` avec swimlanes `Domaine`, et un projet en `(Normale, Mobile)`
- **WHEN** l'utilisateur le glisse dans la cellule `(Critique, CRM)`
- **THEN** le projet prend la priorité `Critique` et `Domaine = CRM`, et un seul `Ctrl+Z` rétablit `(Normale, Mobile)`

#### Scenario: Attribuer à une équipe par glisser-déposer
- **GIVEN** la vue Colonnes groupée par `Équipe` et un projet dans `Bac commun`
- **WHEN** l'utilisateur le glisse dans la colonne `Équipe Galets`
- **THEN** le projet rejoint le bac d'attente de `Équipe Galets` sans dates, sans modifier les briques déjà posées dans le vase

#### Scenario: Dépôt refusé sur le critère Taille
- **GIVEN** la vue Colonnes groupée par `Taille`
- **WHEN** l'utilisateur tente de glisser un projet `M · Gravier` vers la colonne `XL · Gros caillou`
- **THEN** aucun dépôt n'est accepté et la charge du projet reste inchangée

### Requirement: Actions de lot étendues dans le Backlog

Lorsque plusieurs projets sont sélectionnés dans le Backlog (Ctrl+clic, Shift+clic, Ctrl+A ou cases de sélection), une barre d'actions de lot MUST permettre d'appliquer en une seule transaction annulable (`Ctrl+Z`) : définir ou effacer une priorité, ajouter/modifier ou retirer une catégorie (`Clé = Valeur`), placer dans un vase, envoyer dans le bac d'attente d'une équipe, remettre au bac commun ou supprimer.

#### Scenario: Catégorisation en lot
- **GIVEN** 4 projets sélectionnés dans le Backlog
- **WHEN** l'utilisateur applique en lot la catégorie `Trimestre = T1`
- **THEN** les 4 projets reçoivent `Trimestre : T1`, et un seul `Ctrl+Z` la retire des 4 projets

### Requirement: Jeu de démonstration enrichi

Le jeu de démonstration initial MUST inclure plusieurs projets non attribués dans le bac commun, des priorités variées et des métadonnées d'exemple (telles que `Domaine` et `Statut`), tout en conservant des vases sans chevauchement ni débordement.

#### Scenario: Backlog peuplé dès la démo
- **WHEN** l'utilisateur ouvre l'application avec la démo par défaut ou clique sur « Recharger la démo » puis ouvre le mode Backlog
- **THEN** le bac commun contient déjà plusieurs projets priorisés et catégorisés prêts à être groupés et filtrés
