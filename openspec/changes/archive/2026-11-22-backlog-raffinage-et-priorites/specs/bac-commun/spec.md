# Spec Delta

## MODIFIED Requirements

### Requirement: Dock du bac commun

En modes Vases et Étagère, le bac commun MUST s'afficher dans un dock fixé en bas de l'écran, visible quel que soit le défilement des vases. Le dock MUST pouvoir être replié en une barre qui garde le nombre de projets et leur charge totale, et son en-tête MUST proposer un bouton d'accès rapide vers le mode « Backlog ». En mode Backlog, le dock du bas MUST être masqué afin d'éviter la redondance avec la vue plein écran.

#### Scenario: Visible en bas de page
- **GIVEN** quatre équipes dont la dernière est sous le bord de l'écran en mode Vases
- **WHEN** l'utilisateur fait défiler la page jusqu'au dernier vase
- **THEN** le dock du bac commun reste visible en bas de l'écran

#### Scenario: Dock replié
- **GIVEN** un bac commun de 7 projets totalisant 337 j/h
- **WHEN** l'utilisateur replie le dock
- **THEN** seule une barre reste visible, qui indique 7 projets et 337 j/h

#### Scenario: Accès au Backlog depuis le dock
- **GIVEN** le mode Vases affiché avec le dock en bas d'écran
- **WHEN** l'utilisateur clique sur le bouton « Backlog » dans l'en-tête du dock
- **THEN** l'application bascule en mode Backlog et le dock du bas est masqué

### Requirement: Tri des bacs d'attente

Les projets d'un bac d'attente, commun ou d'équipe, MUST s'afficher par priorité décroissante (`Critique`, `Haute`, `Normale`, `Basse`, puis `Non définie`), et à priorité égale par charge décroissante (« les gros cailloux d'abord »).

#### Scenario: Priorités puis gros cailloux d'abord
- **GIVEN** un bac commun contenant un projet sans priorité de 140 j/h, un projet `Haute` de 20 j/h, un projet `Haute` de 45 j/h et un projet `Critique` de 15 j/h
- **THEN** ils s'affichent dans l'ordre `Critique` (15 j/h), `Haute` (45 j/h), `Haute` (20 j/h), puis sans priorité (140 j/h)

#### Scenario: Les gros cailloux d'abord
- **GIVEN** un bac commun contenant des projets sans priorité de 20, 140 et 45 j/h
- **THEN** ils s'affichent dans l'ordre 140, 45, 20 j/h

## ADDED Requirements

### Requirement: Indicateur de priorité sur les briques

Dans le dock et dans les vases, toute brique portant une priorité définie MUST afficher un discret indicateur visuel de sa priorité. Une brique dont la priorité est `Non définie` MUST NOT afficher d'indicateur de priorité.

#### Scenario: Brique priorisée dans le dock et un vase
- **GIVEN** un projet « API Paiement » de priorité `Critique` et un projet « SSO » sans priorité
- **THEN** « API Paiement » affiche un badge de priorité `Critique` dans le dock et dans son vase, tandis que « SSO » n'en affiche pas
