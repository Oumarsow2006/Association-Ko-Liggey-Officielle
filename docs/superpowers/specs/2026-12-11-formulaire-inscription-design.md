# Formulaire d’inscription : champs par défaut, choix et compatibilité

**Statut : approuvée (11/12/2026), mise en œuvre en local.** Les migrations 0010 et 0011 sont préparées et ne sont appliquées à aucune base distante. Aucune donnée distante n’a été modifiée. Les formations de test n’ont pas été modifiées.

Écrit pour : le bureau de Ko Liggey et le développeur qui reprendra le chantier.

## 1. Constat (lecture seule)

- **Formulaire public** : « Nom complet » et « Courriel » sont écrits en dur dans `components/forms/RegistrationForm.tsx`. Les champs du bureau passent par `champsSupplementaires` (`lib/registration.ts`), qui retire ceux qui répètent nom ou courriel.
- **Éditeur du bureau** : affiche 4 lignes vides à chaque ouverture (`app/bureau/formations/[id]/page.tsx:10`). Les options d’un choix se saisissent en texte libre « a ; b ».
- **Cause du risque sur les anciennes demandes** : la fonction `enregistrer_formation` (migration 0004) supprime puis recrée tous les champs à chaque changement de liste. Les nouveaux champs reçoivent de nouveaux identifiants. Or les réponses (`demandes_formation.reponses`) sont indexées par identifiant de champ. Après un changement, la page des demandes affiche « Champ d’une version précédente du formulaire » à la place du libellé (`app/bureau/formations/[id]/demandes/page.tsx`).
- **Formations de test (lecture seule, 11/12/2026)** :
  - « Préparer et réussir un entretien d’embauche » : 0 demande. Champs personnalisés « Nom » et « Prenom », qui répètent le nom et le prénom.
  - « Créer un CV et une lettre de motivation » : 0 demande. Aucun champ personnalisé.
  - Conclusion : aucune réponse ancienne à protéger sur ces deux formations aujourd’hui. Le risque de doublon porte sur la configuration, pas sur des données.
- **Point d’attention** : le serveur de développement sur le port 3000 lit la base distante. Tout changement de code y est visible immédiatement. La proposition doit donc fonctionner avant l’application de la migration.

## 2. Décisions proposées

### D-A. Champs par défaut (Prénom, Nom, Courriel)

- Ils apparaissent toujours, une seule fois, dans l’éditeur et sur le formulaire public, même sans question personnalisée.
- Le bureau peut modifier le libellé, le texte d’aide et l’ordre.
- Ils n’ont pas de bouton de suppression. Le serveur refuse d’enregistrer une liste qui n’en contient pas les trois.
- Courriel garde son type « courriel » et sa validation de forme.
- **Ma décision (à confirmer, question Q1)** : Nom et Courriel restent toujours obligatoires. La base exige déjà un nom et un courriel pour chaque demande, et le bureau doit pouvoir répondre. Le bureau peut modifier l’obligation pour Prénom uniquement.

### D-B. Stockage

- Les trois champs par défaut sont des lignes de `champs_formulaire`, identifiées par une colonne `cle` (`prenom`, `nom`, `courriel`), unique par formation. Ainsi leur libellé et leur ordre sont configurables par formation.
- Nom et Courriel restent dans leurs colonnes existantes (`demandes_formation.nom` et `.courriel`).
- **Prénom** est stocké dans `demandes_formation.reponses` sous la clé réservée `prenom`. **Ma décision (question Q2)** : je préfère cette solution à une colonne `prenom` dédiée, parce qu’une colonne ferait échouer l’inscription sur la base distante tant que la migration n’est pas appliquée.
- Les réponses aux champs personnalisés restent indexées par identifiant de champ, comme aujourd’hui.

### D-C. Doublons

- Un champ personnalisé dont le libellé répète un champ par défaut (prénom, nom, courriel et leurs variantes déjà listées dans `QUESTIONS_STANDARD`) n’est ni affiché ni validé sur le formulaire public.
- Il reste visible dans l’éditeur, avec l’avertissement « Ce champ répète … : il n’est pas affiché au public ». Il n’est jamais supprimé automatiquement.
- Ses réponses déjà reçues restent lisibles dans la liste des demandes.
- Sur l’entretien, les champs « Nom » et « Prenom » resteraient donc en place, cachés. **Suppression : seulement avec votre accord explicite (question Q4)**, car c’est une modification distante.

### D-D. Éditeur du bureau

- À l’ouverture, aucune ligne vide : seuls les trois champs par défaut et les champs existants apparaissent.
- Le bouton « Ajouter un champ » ajoute **une** ligne par clic : libellé, type (texte, choix, case à cocher, date), obligatoire, texte d’aide.
- Type « Choix » : un sous-éditeur d’options (ajouter, modifier, monter, descendre, supprimer).
- Le serveur refuse d’enregistrer un champ « Choix » sans au moins une option non vide, et refuse les options en double.
- Retirer un champ personnalisé l’**archive** (il n’est plus affiché) au lieu de le supprimer. Ses libellés restent disponibles pour les anciennes demandes.
- Composant client `EditeurChamps` (ajout et sous-éditeur d’options). Le reste de la page reste en formulaire serveur existant.

### D-E. Formulaire public

- Une seule liste ordonnée : champs par défaut et champs personnalisés, selon `ordre`.
- Le texte d’aide est lié au champ par `aria-describedby`.
- Un « Choix » affiche les options enregistrées dans un menu, et seule une option enregistrée est acceptée.
- La validation serveur utilise exactement la même liste que l’affichage.

### D-F. Demandes (bureau)

- Affichage : prénom et nom, puis toutes les réponses avec leur libellé, y compris celles des champs archivés ou cachés.
- Anciennes demandes : le « nom » est le nom complet saisi à l’époque (affiché comme « Nom »). Un champ personnalisé « Prenom » déjà répondu reste affiché avec son libellé.
- Avant migration, une réponse dont le champ a été recréé garde le libellé « Champ d’une version précédente » (comportement actuel). Après migration, les champs retirés sont archivés et gardent leur libellé : ce cas ne se produit plus.

### D-G. Migration (additive, non appliquée)

Fichier proposé : `supabase/migrations/0010_formulaire_champs_par_defaut.sql`.

1. `alter table champs_formulaire add column cle text, add column aide text, add column archive_le timestamptz`.
2. Contrainte : `cle` ∈ {`prenom`, `nom`, `courriel`} ou nul.
3. Index unique partiel : `(formation_id, cle)` où `cle` n’est pas nul et `archive_le` est nul.
4. `create or replace function enregistrer_formation` : même signature. Met à jour les lignes par identifiant, insère les nouvelles, **archive** (sans supprimer) les lignes absentes de la liste, refuse une liste sans les trois champs par défaut. Les droits d’exécution sont redéclarés comme dans 0002 et 0004.

Rien n’est supprimé. Aucune donnée existante n’est modifiée par la migration elle-même.

### D-H. Compatibilité avant application de la migration

- Lectures : `select('*')` puis filtrage en JavaScript. Une colonne absente ne provoque pas d’erreur.
- Si `aide` est absent, l’éditeur affiche « Texte d’aide non enregistré : migration 0010 à appliquer » et n’affiche pas le champ d’aide.
- Sans la migration, le formulaire public affiche les champs par défaut en code, et l’inscription fonctionne (le prénom va dans `reponses`).
- Sans la migration, l’ancienne fonction recrée les champs à chaque enregistrement : c’est le comportement actuel, inchangé.

## 3. Ce que je ne ferai pas sans votre accord

- Appliquer la migration sur Supabase distant (vous ou moi, seulement après approbation écrite).
- Modifier les deux formations de test (statut, informations pratiques, champs). Elles sont publiées, et leurs formulaires changeraient.
- Supprimer les champs « Nom » et « Prenom » de l’entretien.
- Toucher aux publications DÉMO ou à l’annonce « IA » (son 404 reste à expliquer, voir le rapport).

## 4. Vérifications prévues

- Tests unitaires : options (valides, vides, en double), champs par défaut, doublons, validation avec aide et choix, mappage des anciennes demandes.
- Test d’intégration local (si Docker est disponible) : conservation des identifiants, archivage, refus sans les champs par défaut, refus d’un choix vide.
- Navigateur, en local uniquement sur le port 3100 après migration locale : éditeur à 1440 et 390 px, formulaire public, anciennes demandes lisibles, pas de défilement horizontal.
- Sur le port 3000 (distant), lecture seule : pages publiques et formulaires des deux formations de test.

## 5. Précisions du 11/12/2026 : Prénom standard, Choix et Cases à cocher

- **Prénom** : champ standard, prérempli pour chaque formation (y compris une nouvelle formation, sans ligne en base : les valeurs par défaut viennent du code). Il apparaît une seule fois dans l’éditeur et sur le formulaire public, avec les mêmes réglages que Nom et Courriel (libellé, texte d’aide, ordre). Il est obligatoire par défaut ; le bureau peut le rendre facultatif. Nom et Courriel restent toujours obligatoires.
- **Choix** (`choice`) : le participant sélectionne une seule option. **Cases à cocher** (`multi`) : il en sélectionne plusieurs. Les deux types partagent l’éditeur d’options (ajouter, modifier, monter, descendre, supprimer). L’éditeur n’apparaît qu’après le choix de l’un de ces types ; une nouvelle question est de type « Texte » par défaut, sans éditeur d’options.
- **Case unique (oui ou non)** (`checkbox`) : type existant, inchangé. Son libellé est précisé pour ne pas le confondre avec les cases à cocher.
- **Stockage** : une question à cases enregistre une liste de textes dans `demandes_formation.reponses`, dans l’ordre des options. Aucune colonne nouvelle. Les anciennes réponses ne changent pas.
- **Validation** : seules les options enregistrées sont acceptées, les doublons sont ignorés, et une case au moins est exigée si le champ est obligatoire. Le bureau ne peut pas enregistrer une liste d’options vide, pour « Choix » comme pour « Cases à cocher ».
- **Bureau** : les réponses à cases s’affichent en une seule ligne, séparées par des virgules.
- **Migration `0011_cases_a_cocher.sql`** : additive. Elle élargit la liste des types autorisés et ne modifie aucune ligne. Elle doit être appliquée après la migration 0010. Elle n’est appliquée à aucune base distante.

## 6. Questions

- **Q1.** Nom et Courriel restent-ils toujours obligatoires ? (Ma proposition : oui.)
- **Q2.** Prénom dans `reponses.prenom` (ma proposition, sans risque avant migration), ou colonne `demandes_formation.prenom` (plus propre, mais la migration devient obligatoire avant tout nouvel envoi) ?
- **Q3.** Retirer un champ : archivage (ma proposition, aucune réponse perdue), ou suppression ?
- **Q4.** Entretien : garder « Nom » et « Prenom » personnalisés cachés, ou les supprimer quand vous l’aurez décidé ?
