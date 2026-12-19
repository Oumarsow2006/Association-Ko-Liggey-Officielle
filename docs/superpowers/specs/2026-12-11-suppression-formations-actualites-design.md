# Suppression de formations et actualités avec photos — conception

Date : 11/12/2026. Projet : site Ko Liggey (Next.js 16, Supabase). Document de référence pour le plan `docs/superpowers/plans/2026-12-11-suppression-formations-actualites.md`.

## 1. Intention

Deux besoins du bureau :

1. **Supprimer une formation** pour de bon, depuis son espace, avec une confirmation qui dit combien de données partent avec elle.
2. **Publier des actualités et réalisations** : annonces, activités réalisées, formations terminées, autres réalisations. Chaque publication peut avoir plusieurs photos, avec un texte alternatif.

Public : les membres du bureau (connectés, rôle contrôlé par la base). Les visiteurs ne voient que le publié.

## 2. Périmètre

Dans le périmètre :
- suppression d'une formation (page d'édition de la formation), avec décompte des demandes et champs liés ;
- catégorie sur chaque publication (création et modification) ;
- page de modification d'une publication (`/bureau/annonces/[id]`) : titre, texte, catégorie, publication, photos ;
- photos : ajout (jusqu'à 4 par envoi, 8 au total), aperçu avant envoi, retrait, texte alternatif modifiable ;
- affichage des photos sur `/annonces/[slug]`, seulement si la publication est publiée ;
- renommage de la rubrique en « Actualités et réalisations » dans l'interface ; les routes ne changent pas (`/annonces`, `/annonces/[slug]`, `/bureau/annonces`).

Hors périmètre :
- application des migrations sur le projet distant (interdit pour cette tâche) ;
- réordonnancement des photos, légendes, recadrage, galerie plein écran ;
- filtre par catégorie sur le site public (la catégorie est seulement affichée).

## 3. Approches envisagées

### 3.1 Suppression d'une formation

- **A. Suppression définitive, avec cascade explicite et vérification du décompte (retenue).** La page affiche le nombre de champs et de demandes d'inscription. Le bureau coche une case de compréhension, puis confirme. La base refuse la suppression si le nombre de demandes a changé entre-temps. Tout se fait dans une seule fonction SQL (une transaction).
- **B. Détacher les demandes** (mettre `formation_id` à nul) pour les garder. Rejetée : des demandes sans formation perdent leur contexte, des données personnelles seraient conservées sans raison, et la colonne est obligatoire aujourd'hui.
- **C. Suppression logique seulement** (l'archivage existe déjà). Rejetée : le bureau demande une suppression réelle.

### 3.2 Stockage des photos

- **A. Bucket privé, règles de lecture liées à l'état de publication, URLs signées générées côté serveur (retenue).** Un visiteur ne peut lire une photo que si sa publication est publiée. Le bureau lit et écrit.
- **B. Bucket public** : rejeté. Toute photo serait lisible à partir de son adresse, même après dépublication. Le document de conception exige « lecture publique seulement pour les contenus publiés ».

### 3.3 Envoi des photos

- **A. Action serveur avec la session du bureau (retenue).** La règle de stockage vérifie le rôle, comme pour les autres écritures.
- **B. Clé `service_role`** : rejetée. Elle contourne la RLS et ne doit pas servir à un envoi de membre.

## 4. Décisions prises (mes choix, à relire)

| Sujet | Choix | Pourquoi |
|---|---|---|
| Catégories | `annonce`, `activite`, `formation_terminee`, `autre` ; libellés « Annonce », « Activité réalisée », « Formation terminée », « Autre réalisation » | Reprend la liste du message ; valeur par défaut `annonce` pour les lignes existantes |
| Photos par publication | 8 maximum | Limite raisonnable pour une page d'association ; appliquée par la base (déclencheur) |
| Photos par envoi | 4 maximum | Garde les envois sous la limite du corps de requête (voir 5.4) |
| Taille | 5 Mo maximum par photo | Limite du bucket et contrôle côté serveur |
| Formats | JPEG, PNG, WebP | Pas de SVG (peut contenir du script) ; le format est vérifié sur les premiers octets, pas seulement sur le type déclaré |
| Nom de fichier | jamais utilisé dans le chemin : chemin = `<id de la publication>/<uuid>.<ext>` | Évite les collisions et les caractères dangereux |
| Texte alternatif | obligatoire, 1 à 300 caractères | Exigé par le document de conception, section 10 |
| Suppression d'une formation | case de compréhension + confirmation du navigateur + vérification du décompte en base | Explicite, et protégée contre une demande reçue pendant la confirmation |
| Archivage | inchangé. Le libellé de la case est précisé : l'archivage ne supprime rien | Le bureau peut toujours masquer sans supprimer |
| Modification d'une publication | nouvelle page `/bureau/annonces/[id]` | Les photos ont besoin d'un écran dédié |

**Changement par rapport à la spec (section 7).** La spec disait : « Une formation archivée n'est jamais supprimée ». Cette règle reste vraie pour l'archivage : archiver ne supprime rien. Mais une formation peut désormais être supprimée explicitement par le bureau. La spec sera mise à jour (tâche finale du plan).

## 5. Données et migrations

Deux nouvelles migrations, créées dans `supabase/migrations/` et **non appliquées au projet distant** :

### 5.1 `0005_suppression_formation.sql`

- Fonction `supprimer_formation(p_id uuid, p_demandes_attendues integer) returns integer`, `security invoker`, `search_path` vide.
- Verrouille la formation (`for update`). Si elle n'est pas visible pour l'appelant : `formation introuvable`.
- Compte les demandes ; si le nombre diffère de `p_demandes_attendues` : `demandes_modifiees`, rien n'est supprimé.
- Supprime la formation. Les champs (`champs_formulaire`) et les demandes (`demandes_formation`) partent par leurs clés étrangères `on delete cascade` (migration 0001), dans la même transaction.
- Droits : retirée à `public` et `anon`, accordée à `authenticated` et `service_role`.

### 5.2 `0006_actualites_photos.sql`

- `annonces.categorie text not null default 'annonce'`, avec contrainte sur les quatre valeurs.
- Table `annonce_photos` : `id`, `annonce_id` (cascade), `chemin text not null unique`, `texte_alternatif` (1 à 300 caractères après `btrim`), `created_at` (`clock_timestamp()`, pour un ordre stable).
- Déclencheur avant insertion : verrouille la publication, refuse la 9e photo (`trop de photos pour une publication`).
- RLS sur `annonce_photos` : lecture publique seulement si la publication est publiée ; tout pour le bureau.
- Bucket `actualites` : privé, limite 5 242 880 octets, types `image/jpeg`, `image/png`, `image/webp`.
- Règles sur `storage.objects` (bucket `actualites` uniquement) :
  - lecture pour `anon` et `authenticated` si la photo appartient à une publication publiée ;
  - lecture pour le bureau (aperçus) ;
  - ajout pour le bureau, seulement dans le dossier d'une publication existante ;
  - suppression pour le bureau.
- Droits de table : `annonce_photos` lisible par `anon` et `authenticated` ; écriture pour `authenticated` seulement. Les nouvelles tables ne reçoivent pas les droits automatiquement : ils sont écrits dans la migration (la 0001 avait tout révoqué).

## 6. Sécurité

- Les deux écritures passent par la session du bureau (`boardSession`) et sont protégées par la RLS et les fonctions `security invoker`. La clé secrète n'est jamais utilisée pour ces actions.
- Les URLs signées (photos publiques) sont créées avec la clé anonyme, côté serveur, avec une durée de 1 heure. Elles ne sont jamais mises en cache par l'optimiseur d'images (`unoptimized`).
- Le fichier est vérifié avant envoi : nombre, taille, type déclaré, premiers octets. Tout est vérifié avant le premier envoi, pour ne pas laisser une publication à moitié remplie.
- Le chemin de stockage d'une photo n'est jamais lu depuis le formulaire : pour la suppression, il est relu en base.
- Les textes (titres, textes alternatifs) sont affichés comme du texte, jamais comme du HTML.

## 7. Parcours

**Formation** (`/bureau/formations/[id]`) : formulaire d'édition inchangé ; en bas, une section « Supprimer la formation » avec le nombre de champs, le nombre de demandes d'inscription, une case « je comprends que ... est définitive », un bouton de suppression protégé par une confirmation du navigateur. Réussite : retour à `/bureau/formations` avec « Formation supprimée ». Demandes modifiées entre-temps : message d'erreur, rien n'est supprimé.

**Actualités** (`/bureau/annonces`) : rubrique renommée, catégorie affichée, lien « Modifier » vers `/bureau/annonces/[id]`. Création avec catégorie.

**Modification** (`/bureau/annonces/[id]`) : formulaire titre / texte / catégorie / publiée ; section Photos : photos existantes (aperçu, texte alternatif modifiable, retrait), puis ajout (choix de fichiers, aperçus, texte alternatif par photo, retrait avant envoi, compteur « n sur 8 »).

**Public** (`/annonces`, `/annonces/[slug]`) : titre « Actualités et réalisations », catégorie sous le titre, galerie des photos seulement si la publication est publiée.

## 8. Tests et vérifications

- Tests unitaires (vitest) des fonctions pures : catégories, détection de format, chemins.
- Tests des actions du bureau avec un faux client (même méthode que `tests/bureau-actions.test.ts`) : confirmation requise, décompte transmis, erreurs, champs refusés, aucune écriture hors règle.
- Tests SQL sur PGlite (même méthode que `tests/migration.test.ts`) : droits de la fonction, décompte, cascade, limite de 8 photos, règles de stockage pour un visiteur, un non-membre et un membre.
- `npx tsc --noEmit`, `npx eslint app components lib`, `npx vitest run`.
- Vérification visuelle : pages publiques et pages du bureau dans une copie isolée (sans Supabase distant), comme pour la passe précédente, en 1440 et 390 px.
- **Non vérifié ici** : Docker n'est pas démarré, donc `supabase start` n'a pas été lancé. Les règles de stockage réelles de Supabase, la signature d'URL avec la clé anonyme et l'application des migrations restent à vérifier sur une instance locale puis, après accord, sur le projet distant.

## 9. Ce qui reste à faire après cette tâche

1. Relire les deux migrations.
2. Les appliquer sur une instance locale (`npx supabase start` puis `npx supabase db reset`), et lancer `tests/integration`.
3. Vérifier sur cette instance : création d'une photo par le bureau, lecture anonyme seulement si publiée, refus d'une photo hors dossier.
4. Appliquer 0005 et 0006 au projet distant, à la main ou par `supabase db push`, après accord explicite.
