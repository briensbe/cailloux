# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Deux modes d'affichage`
- TO: `### Requirement: Modes d'affichage`

## MODIFIED Requirements

### Requirement: Modes d'affichage

L'utilisateur MUST pouvoir basculer entre les modes « Vases », « Étagère » et « Backlog » depuis la barre d'outils. Le mode choisi MUST être retenu d'une visite à l'autre et MUST NOT entrer dans l'historique d'annulation. Le mode Vases MUST rester inchangé.

#### Scenario: Basculer
- **GIVEN** le mode Vases ou le mode Backlog
- **WHEN** l'utilisateur choisit « Étagère » dans la barre d'outils
- **THEN** tous les vases s'affichent en miniature sur l'Étagère, et Ctrl+Z ne revient pas au mode précédent

#### Scenario: Mode retenu
- **GIVEN** l'Étagère affichée
- **WHEN** l'utilisateur recharge la page
- **THEN** l'Étagère s'affiche à nouveau

### Requirement: Vases miniatures

L'Étagère MUST montrer chaque vase en miniature, avec les mêmes briques aux mêmes semaines et lignes, dans les mêmes couleurs. La hauteur de chaque vase MUST rester proportionnelle à son effectif. Le nom, la charge, la forme et, lorsqu'elle est définie, la priorité d'une brique MUST être lisibles au survol, sans surcharger la surface miniature de badges de priorité.

#### Scenario: Hauteur proportionnelle
- **GIVEN** une équipe de 8 personnes et une équipe de 2 personnes
- **THEN** sur l'Étagère, le vase de la première est quatre fois plus haut que celui de la seconde

#### Scenario: Survol d'une brique
- **WHEN** l'utilisateur survole une brique miniature
- **THEN** il lit son nom, sa charge, son nombre de personnes et son nombre de semaines

#### Scenario: Survol d'une brique priorisée
- **GIVEN** une brique miniature portant la priorité `Critique`
- **WHEN** l'utilisateur survole cette brique miniature
- **THEN** il lit son nom, sa priorité `Critique`, sa charge, son nombre de personnes et son nombre de semaines
