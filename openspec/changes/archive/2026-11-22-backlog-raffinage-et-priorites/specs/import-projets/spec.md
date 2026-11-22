# Spec Delta

## MODIFIED Requirements

### Requirement: Ouvrir un fichier à importer

En modes Vases (sur le dock) et Backlog (sur la vue ou via « Importer… »), l'utilisateur MUST pouvoir importer un `.xlsx` ou un export JSON de planification (`.json`) par dépôt ou bouton. Un `.xlsx` MUST ouvrir l'aperçu d'import, un `.json` l'aperçu de comparaison, et la zone de dépôt MUST s'éclairer au survol. En mode Étagère, l'import MUST NOT être proposé.

#### Scenario: Dépôt sur le dock
- **GIVEN** le mode Vases
- **WHEN** l'utilisateur glisse un fichier `.xlsx` depuis son explorateur de fichiers et le lâche sur le dock
- **THEN** l'aperçu d'import s'ouvre avec les lignes du fichier

#### Scenario: Bouton Importer
- **WHEN** l'utilisateur clique sur « Importer… » dans le dock ou en mode Backlog et choisit un fichier `.xlsx`
- **THEN** l'aperçu d'import s'ouvre avec les lignes du fichier

#### Scenario: Export JSON
- **GIVEN** le mode Vases ou le mode Backlog
- **WHEN** l'utilisateur dépose un export JSON de planification sur la zone d'import active
- **THEN** l'aperçu de comparaison s'ouvre, regroupé par équipe

#### Scenario: Étagère en lecture seule
- **GIVEN** le mode Étagère
- **WHEN** l'utilisateur lâche un fichier sur le dock
- **THEN** rien n'est importé et aucun aperçu ne s'ouvre

### Requirement: Métadonnées conservées

Chaque projet importé MUST garder comme métadonnées les valeurs non vides de toutes les colonnes de sa ligne autres que le nom et la colonne « Priorité » (lorsqu'elle est reconnue), chacune sous le nom de sa colonne tel qu'il apparaît dans le fichier. Les métadonnées MUST survivre aux déplacements, aux changements de forme, à l'annulation et au rechargement de la page.

#### Scenario: Métadonnées d'une ligne
- **GIVEN** une ligne « Offre crypto » avec Code Projet `2026_002`, Statut « En cours », Priorité « Haute », Référence Externe `SUIVI-2177` et une description vide
- **WHEN** elle est importée
- **THEN** le projet reçoit la priorité `Haute` et a pour métadonnées Code Projet, Statut et Référence Externe, sans Description ni doublon Priorité

#### Scenario: Après un rechargement
- **GIVEN** un projet importé posé ensuite dans un vase
- **WHEN** l'utilisateur recharge la page
- **THEN** le projet a toujours ses métadonnées

### Requirement: Afficher les métadonnées

L'inspecteur MUST afficher une section « Métadonnées / Catégories » sur tout projet sélectionné (importé ou créé à la main) permettant de consulter, modifier, ajouter ou supprimer des paires `Clé -> Valeur`, avec auto-complétion des clés et valeurs déjà présentes dans le planning. Toute modification de métadonnée MUST être annulable par `Ctrl+Z` et survivre au rechargement.

#### Scenario: Projet importé
- **WHEN** l'utilisateur sélectionne un projet importé et modifie la valeur de « Chef de Projet » dans l'inspecteur
- **THEN** la nouvelle valeur est enregistrée immédiatement et annulable par `Ctrl+Z`

#### Scenario: Projet créé à la main
- **GIVEN** un projet créé avec « + Caillou » sans aucune métadonnée
- **WHEN** l'utilisateur sélectionne ce projet dans l'inspecteur et ajoute `Domaine : CRM`
- **THEN** le projet porte désormais la métadonnée `Domaine : CRM`, exploitable dans le Backlog pour grouper et filtrer

## ADDED Requirements

### Requirement: Priorité d'après la colonne d'origine

Si le fichier `.xlsx` contient une colonne « Priorité » (ou « Priority », sans tenir compte de la casse ni des accents), le système MUST convertir les valeurs reconnues (`Critique` / `P1`, `Haute` / `P2`, `Normale` / `Moyenne` / `P3`, `Basse` / `Faible` / `P4`) vers le niveau de priorité du projet. Toute valeur vide ou non reconnue MUST laisser la priorité à `Non définie` sans bloquer l'import.

#### Scenario: Priorité reconnue à l'import
- **GIVEN** un fichier `.xlsx` contenant une colonne « Priorité » avec les valeurs `P1` pour « API Paiement » et `Haute` pour « Portail »
- **WHEN** l'utilisateur valide l'import
- **THEN** « API Paiement » est créé avec la priorité `Critique` et « Portail » avec la priorité `Haute`

#### Scenario: Priorité absente ou inconnue
- **GIVEN** un fichier `.xlsx` dont une ligne a la valeur `À voir` dans la colonne « Priorité »
- **WHEN** l'utilisateur valide l'import
- **THEN** le projet est importé normalement avec la priorité `Non définie`
