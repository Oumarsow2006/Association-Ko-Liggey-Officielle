# Suppression de formations et actualités avec photos — plan d'implémentation

> **For agentic workers:** exécution inline dans cette session (superpowers:executing-plans). Les étapes utilisent la syntaxe `- [ ]`.

**Goal:** permettre au bureau de supprimer une formation (avec décompte et confirmation), et de publier des actualités et réalisations avec catégorie et photos (Supabase Storage, règles d'accès).

**Architecture:** deux migrations SQL (0005 suppression, 0006 actualités et photos), testées sur PGlite. Logique pure dans `lib/actualites.ts` et `lib/photos.ts`. Actions serveur du bureau avec la session (`boardSession`), jamais la clé secrète. Pages publiques lisant le publié seulement, photos par URL signée de 1 heure.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Supabase (Postgres, RLS, Storage), vitest, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-11-suppression-formations-actualites-design.md` (la spec fait foi ; le plan en découle).

## Global Constraints

- Dossier non git : aucun commit. Les étapes « commit » du modèle n'existent pas ici.
- Ne jamais appliquer une migration au projet distant. Ne jamais ouvrir ni lire `.env.local`. Ne jamais contacter le projet Supabase distant.
- La clé `SUPABASE_SERVICE_ROLE_KEY` n'est jamais utilisée par ces actions, jamais préfixée `NEXT_PUBLIC_`.
- Les routes existantes restent : `/annonces`, `/annonces/[slug]`, `/bureau/annonces`, `/bureau/formations/[id]`.
- Limites : 8 photos par publication ; 4 photos par envoi ; 5 Mo par photo ; JPEG, PNG, WebP ; texte alternatif de 1 à 300 caractères.
- Catégories : `annonce`, `activite`, `formation_terminee`, `autre`.
- Libellés : « Actualités et réalisations » pour la rubrique.
- Commande de test complète : `npx vitest run` (base : 147 réussis, 15 ignorés).

## Pre-flight

Interfaces partagées :
- Tâche 1 produit `lib/actualites.ts` et `lib/photos.ts`, consommés par les tâches 7, 8, 9, 10.
- Tâche 2 et 3 produisent les fonctions et tables SQL, consommées par les tâches 5, 7, 8, 10.
- Pas de conflit trouvé : les tâches 5 et 7 touchent des fichiers d'actions distincts (`app/bureau/formations/[id]/actions.ts` et `app/bureau/annonces/actions.ts`).

Ledger : `.superpowers/sdd/2026-12-11-suppression-formations-actualites/progress.md` (à supprimer en fin de tâche).

---

### Task 1 : fonctions pures (catégories, photos)

**Files:**
- Create: `lib/actualites.ts`, `lib/photos.ts`
- Test: `tests/actualites.test.ts`, `tests/photos.test.ts`

**Interfaces:**
- Produces (`lib/actualites.ts`):
  - `export const CATEGORIES = ['annonce', 'activite', 'formation_terminee', 'autre'] as const`
  - `export type Categorie = (typeof CATEGORIES)[number]`
  - `export function parseCategorie(valeur: string): Categorie | null`
  - `export function libelleCategorie(categorie: Categorie): string` — « Annonce », « Activité réalisée », « Formation terminée », « Autre réalisation ».
- Produces (`lib/photos.ts`):
  - `export const BUCKET_PHOTOS = 'actualites'`
  - `export const MAX_PHOTOS_PAR_PUBLICATION = 8`
  - `export const MAX_PHOTOS_PAR_ENVOI = 4`
  - `export const TAILLE_MAX_PHOTO = 5 * 1024 * 1024`
  - `export const TEXTE_ALTERNATIF_MAX = 300`
  - `export const DUREE_URL_PHOTO = 3600`
  - `export type TypePhoto = 'image/jpeg' | 'image/png' | 'image/webp'`
  - `export function detecterTypePhoto(entete: Uint8Array): TypePhoto | null` — JPEG `FF D8 FF` ; PNG `89 50 4E 47 0D 0A 1A 0A` ; WebP : `RIFF` aux octets 0 à 3 et `WEBP` aux octets 8 à 11.
  - `export function cheminPhoto(annonceId: string, type: TypePhoto, identifiant: string): string` — `<annonceId>/<identifiant>.<jpg|png|webp>`.

- [ ] **Step 1 : tests de catégories.** `tests/actualites.test.ts` : `parseCategorie('activite')` → `'activite'` ; `parseCategorie('sport')` → `null` ; `parseCategorie('')` → `null` ; `libelleCategorie('formation_terminee')` → `'Formation terminée'`.
- [ ] **Step 2 : lancer, constater l'échec** `npx vitest run tests/actualites.test.ts` (module absent).
- [ ] **Step 3 : implémenter `lib/actualites.ts`** (`CATEGORIES.includes` via type guard).
- [ ] **Step 4 : tests de photos.** `tests/photos.test.ts` : `detecterTypePhoto` reconnaît un en-tête JPEG, PNG, WebP ; renvoie `null` pour un SVG (`<svg`), pour un texte, pour un en-tête tronqué (moins de 12 octets) ; `cheminPhoto('a1', 'image/png', 'x9')` → `'a1/x9.png'` ; `TAILLE_MAX_PHOTO` = 5242880.
- [ ] **Step 5 : échec attendu**, puis **implémenter `lib/photos.ts`**.
- [ ] **Step 6 :** `npx vitest run tests/actualites.test.ts tests/photos.test.ts` — réussi.

### Task 2 : migration 0005, suppression d'une formation

**Files:**
- Create: `supabase/migrations/0005_suppression_formation.sql`
- Modify: `tests/migration.test.ts` (ajouter `0005` au tableau `MIGRATIONS` et un `describe('migration 0005 : suppression de formation')`)

**Interfaces:**
- Produces: `supprimer_formation(p_id uuid, p_demandes_attendues integer) returns integer` ; `security invoker` ; `set search_path = ''` ; erreurs `formation introuvable` et `demandes_modifiees` ; droits : `revoke all from public, anon` ; `grant execute to authenticated, service_role`.

- [ ] **Step 1 : tests PGlite** (dans un nouveau `describe`) :
  - un membre supprime une formation avec 2 demandes et 1 champ quand `p_demandes_attendues = 2` : retour `2`, formation absente, champs absents, demandes absentes.
  - `p_demandes_attendues = 1` avec 2 demandes : rejet `/demandes_modifiees/`, les 2 demandes et la formation restent.
  - un compte non membre : rejet `/formation introuvable/`, rien supprimé.
  - un visiteur (`anon`) : rejet `/permission denied/`.
  - formation sans demande, attendu 0 : suppression réussie, retour `0`.
- [ ] **Step 2 : lancer, constater l'échec** (fonction absente).
- [ ] **Step 3 : écrire la migration** : `create or replace function public.supprimer_formation`, avec `perform 1 from public.formations where id = p_id for update` puis `if not found then raise exception 'formation introuvable'`, puis le décompte et `raise exception 'demandes_modifiees'` si différent, puis `delete`, `return`. Droits en fin de fichier.
- [ ] **Step 4 :** `npx vitest run tests/migration.test.ts` — tous les tests passent (le test existant « crée les sept tables » reste vrai à cette étape).

### Task 3 : migration 0006, catégories, photos et stockage

**Files:**
- Create: `supabase/migrations/0006_actualites_photos.sql`
- Modify: `tests/migration.test.ts` :
  - ajouter `0006` au tableau `MIGRATIONS` ;
  - ajouter au `SUPABASE_STUB` le schéma `storage` : table `storage.buckets(id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[])`, table `storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, created_at timestamptz default now())`, `alter table storage.objects enable row level security`, `grant usage on schema storage`, `grant select, insert, delete on storage.objects to anon, authenticated, service_role` ;
  - passer le test « crée les sept tables » à huit (table `annonce_photos`).

**Interfaces:**
- Produces: colonne `annonces.categorie` ; table `annonce_photos(id, annonce_id, chemin unique, texte_alternatif, created_at)` ; déclencheur `annonce_photos_nombre` ; bucket `actualites` ; politiques `actualites_lecture_publiee`, `actualites_lecture_bureau`, `actualites_ajout_bureau`, `actualites_suppression_bureau`, `annonce_photos_lecture_publique`, `annonce_photos_bureau`.

- [ ] **Step 1 : tests PGlite** :
  - `categorie` : `'activite'` accepté, `'sport'` refusé (`/check constraint/`), valeur par défaut `'annonce'` pour une ligne insérée sans catégorie.
  - `annonce_photos` : un visiteur voit les photos d'une publication publiée seulement ; un membre les voit toutes.
  - texte alternatif vide (`'   '`) refusé (`/check constraint/`).
  - neuf photos sur une publication : la 9e est refusée (`/trop de photos/`).
  - bucket : `select file_size_limit from storage.buckets where id = 'actualites'` vaut `5242880`.
  - stockage, visiteur : lit `name` d'une photo d'une publication publiée ; ne lit pas celle d'une publication dépubliée.
  - stockage, membre : peut insérer `<id de publication existante>/x.png` ; ne peut pas insérer `inconnu/x.png` (`/row-level security|permission denied/`).
  - stockage, visiteur : ne peut pas insérer (`/row-level security|permission denied/`).
- [ ] **Step 2 : lancer, constater l'échec.**
- [ ] **Step 3 : écrire la migration** dans cet ordre : colonne ; table ; index ; déclencheur (`security invoker`, `perform 1 from public.annonces where id = new.annonce_id for update`, compte, `raise exception 'trop de photos pour une publication' using errcode = 'check_violation'`) ; RLS ; grants (`select` à `anon, authenticated` ; `insert, update, delete` à `authenticated`) ; politiques de table ; bucket (`on conflict (id) do update`) ; politiques de stockage. Pour l'ajout : `with check (bucket_id = 'actualites' and public.est_membre_bureau() and exists (select 1 from public.annonces a where a.id::text = split_part(storage.objects.name, '/', 1)))`.
- [ ] **Step 4 :** `npx vitest run tests/migration.test.ts` — réussi.

### Task 4 : taille du corps des actions serveur

**Files:**
- Modify: `next.config.ts` (ajouter `experimental: { serverActions: { bodySizeLimit: '22mb' } }`)
- Modify: `tests/next-config.test.ts`

**Interfaces:** aucune. 4 photos de 5 Mo = 20 Mo, plus l'enveloppe.

- [ ] **Step 1 : test** : `nextConfig.experimental?.serverActions?.bodySizeLimit` vaut `'22mb'`.
- [ ] **Step 2 : échec** (valeur absente), puis **modifier `next.config.ts`**.
- [ ] **Step 3 :** `npx vitest run tests/next-config.test.ts` — réussi.

### Task 5 : action de suppression d'une formation

**Files:**
- Modify: `app/bureau/formations/[id]/actions.ts` (ajouter `supprimerFormation`)
- Modify: `components/bureau/Notice.tsx` (messages `supprimee`, `confirmation`, `demandes_modifiees`)
- Create: `tests/suppression-formation.test.ts`

**Interfaces:**
- Produces: `supprimerFormation(formationId: string, formData: FormData): Promise<void>`. Lit `confirmation` (doit valoir `on`), `demandes` (entier positif ou zéro, sinon erreur). Appelle `supabase.rpc('supprimer_formation', { p_id, p_demandes_attendues })`.
- Redirections : succès `/bureau/formations?message=supprimee` ; sans confirmation `/bureau/formations/<id>?message=confirmation` ; message SQL `demandes_modifiees` → `?message=demandes_modifiees` ; `formation introuvable` → `?message=introuvable` ; autre erreur → `?message=erreur`.

- [ ] **Step 1 : tests** (même faux client que `tests/bureau-actions.test.ts`, et `redirect` qui lance `REDIRECT <url>`) :
  - sans case cochée : redirection `confirmation`, `rpc` jamais appelé ;
  - avec `confirmation=on` et `demandes=2` : `rpc` appelé avec `('supprimer_formation', { p_id: 'f1', p_demandes_attendues: 2 })`, redirection `supprimee` ;
  - `demandes` non numérique (`'deux'`) : redirection `erreur`, `rpc` jamais appelé ;
  - erreur `demandes_modifiees` renvoyée par la base : redirection `demandes_modifiees` ;
  - erreur `formation introuvable` : redirection `introuvable` ;
  - autre erreur : redirection `erreur`.
- [ ] **Step 2 : échec attendu.**
- [ ] **Step 3 : implémenter** `supprimerFormation`, et ajouter les trois messages dans `TEXTES`, avec `confirmation`, `demandes_modifiees` et `introuvable` dans la liste `ERREURS` de `Notice.tsx`.
- [ ] **Step 4 :** `npx vitest run tests/suppression-formation.test.ts` — réussi.

### Task 6 : section de suppression sur la page de formation

**Files:**
- Modify: `app/bureau/formations/[id]/page.tsx`

**Interfaces:** consomme `supprimerFormation` (tâche 5).

- [ ] **Step 1 :** charger le nombre de demandes et de champs (`select('id', { count: 'exact', head: true })` sur `demandes_formation` et `champs_formulaire`, filtrés par `formation_id`).
- [ ] **Step 2 :** ajouter après le formulaire principal une section `<h2>Supprimer la formation</h2>`, avec un texte qui dit : « Supprime définitivement la formation, ses N champs et ses M demandes d'inscription, avec les données personnelles qu'elles contiennent. Pour masquer la formation sans la supprimer, utilisez l'archivage. » (les nombres au singulier ou pluriel selon le cas).
- [ ] **Step 3 :** formulaire séparé (pas imbriqué) : `<form action={supprimerLaFormation}>` avec `<input type="hidden" name="demandes" value={N}>`, une case `name="confirmation"` au libellé « Je comprends que cette suppression est définitive et supprime aussi ces demandes », et `<BoutonConfirme message="Supprimer définitivement cette formation et ses demandes ?" className="button-secondary">Supprimer la formation</BoutonConfirme>`. Le bouton est dans `components/bureau/BoutonConfirme.tsx`.
- [ ] **Step 4 :** libellé de la case « Archivée » : « Archivée (masquée du public ; l'archivage ne supprime rien) ».
- [ ] **Step 5 :** `npx tsc --noEmit` et `npx eslint app components lib` sans erreur.

### Task 7 : actions sur les publications (catégorie, modification, suppression)

**Files:**
- Modify: `app/bureau/annonces/actions.ts`
- Create: `tests/actualites-actions.test.ts`

**Interfaces:**
- `createAnnonce(formData)` : lit `categorie` (`parseCategorie`, sinon redirection `categorie`) ; insère la catégorie.
- `modifierAnnonce(annonceId: string, formData: FormData)` : met à jour `titre` (obligatoire, sinon `titre`), `texte`, `categorie`, `publiee`. Redirection `/bureau/annonces/<id>?message=enregistre`. Zéro ligne mise à jour : `introuvable`.
- `supprimerAnnonce(formData)` : lit les chemins des photos (`annonce_photos` pour cette publication) **avant** la suppression ; supprime la publication (les photos partent en cascade en base) ; puis retire les fichiers du stockage (`storage.from(BUCKET_PHOTOS).remove(chemins)`) si la liste n'est pas vide. Une erreur sur le stockage ne fait pas échouer l'action, car la publication est déjà supprimée ; la redirection reste `supprime`.

- [ ] **Step 1 : tests** (faux client avec `from`, `storage.from().remove` et `select` des photos) :
  - `createAnnonce` avec `categorie=sport` : redirection `categorie`, aucune insertion ;
  - `modifierAnnonce` avec titre vide : redirection `titre` ;
  - `modifierAnnonce` avec une ligne mise à jour : redirection `enregistre`, et `update` reçoit `categorie: 'activite'` ;
  - `modifierAnnonce` sans ligne : redirection `introuvable` ;
  - `supprimerAnnonce` avec deux photos : `remove` appelé avec les deux chemins, après la suppression de la ligne `annonces` ;
  - `supprimerAnnonce` sans photo : `remove` jamais appelé.
- [ ] **Step 2 : échec attendu.**
- [ ] **Step 3 : implémenter.** Ne pas exporter de constantes depuis ce fichier (`'use server'`).
- [ ] **Step 4 :** `npx vitest run tests/actualites-actions.test.ts tests/bureau-actions.test.ts` — réussi.

### Task 8 : actions sur les photos

**Files:**
- Modify: `app/bureau/annonces/actions.ts`
- Modify: `tests/actualites-actions.test.ts`
- Modify: `components/bureau/Notice.tsx` (messages `categorie`, `titre`, `photos_ajoutees`, `photo_aucune`, `photo_trop_nombreuses`, `photo_limite`, `photo_taille`, `photo_format`, `photo_alt`, `photo_supprimee`, `alt_enregistre`)

**Interfaces:**
- `ajouterPhotos(annonceId: string, formData: FormData)` :
  1. fichiers : `formData.getAll('photos')`, seulement les `File` de taille > 0 ;
  2. textes : `formData.getAll('alt')`, en texte, `trim` ;
  3. contrôles, **avant tout envoi** : aucun fichier → `photo_aucune` ; plus de 4 → `photo_trop_nombreuses` ; nombre de textes ≠ nombre de fichiers, ou texte vide ou plus de 300 caractères → `photo_alt` ; taille > 5 Mo → `photo_taille` ; `detecterTypePhoto` (lu sur les 12 premiers octets de `file.slice(0, 12)`) nul → `photo_format` ;
  4. total existant + envoi > 8 → `photo_limite` (le compte se lit en base, la base refait le contrôle) ;
  5. pour chaque fichier : `storage.from(BUCKET_PHOTOS).upload(cheminPhoto(...), fichier, { contentType, upsert: false })`, puis `insert` dans `annonce_photos`. Si l'insertion échoue : retirer le fichier envoyé, redirection `erreur`.
  - Réussite : `/bureau/annonces/<id>?message=photos_ajoutees`.
- `supprimerPhoto(formData)` : lit `annonceId` et `id` ; supprime la ligne `annonce_photos` (`eq id` **et** `eq annonce_id`) et lit le `chemin` renvoyé ; zéro ligne → `introuvable` ; puis `storage.remove([chemin])` (une erreur ici ne change pas la réussite). Réussite : `photo_supprimee`.
- `modifierTexteAlternatif(formData)` : `texte_alternatif` de 1 à 300 caractères, sinon `photo_alt` ; `update` sur `eq id` et `eq annonce_id`. Réussite : `alt_enregistre`.

- [ ] **Step 1 : tests** (faux client avec `storage.from(...)` enregistrant `upload`, `remove`, et les écritures) :
  - aucune photo → `photo_aucune`, aucun `upload` ;
  - 5 fichiers → `photo_trop_nombreuses`, aucun `upload` ;
  - un fichier au format SVG (en-tête `<svg`) → `photo_format`, aucun `upload` ;
  - un fichier PNG déclaré en `image/jpeg` : son type réel (PNG) est utilisé pour le chemin et `contentType` (`image/png`) ;
  - un texte alternatif manquant → `photo_alt`, aucun `upload` ;
  - total existant 8 → `photo_limite` ;
  - envoi réussi de deux photos : `upload` appelé deux fois avec des chemins `<annonceId>/<uuid>.jpg|png`, `insert` deux fois ;
  - `supprimerPhoto` sans ligne → `introuvable`, `remove` non appelé ;
  - `supprimerPhoto` réussi → `remove` avec le chemin lu en base, pas celui du formulaire ;
  - `modifierTexteAlternatif` vide → `photo_alt`.
- [ ] **Step 2 : échec attendu.**
- [ ] **Step 3 : implémenter** en réutilisant `lib/photos.ts` et `lib/actualites.ts`. Le `File` est passé directement à `upload`.
- [ ] **Step 4 :** `npx vitest run tests/actualites-actions.test.ts` — réussi.

### Task 9 : interface du bureau (liste, modification, photos)

**Files:**
- Modify: `app/bureau/annonces/page.tsx` (titre « Actualités et réalisations », champ catégorie dans le formulaire de création, catégorie et nombre de photos dans la liste, lien « Modifier »)
- Create: `app/bureau/annonces/[id]/page.tsx`
- Create: `components/bureau/ChoixPhotos.tsx` (composant client)
- Modify: `app/globals.css` (classes `.photos-liste`, `.choix-photos`, `.apercu`)
- Modify: `app/bureau/layout.tsx` (lien « Actualités et réalisations »), `app/bureau/page.tsx` (étiquette « Actualités et réalisations »)

**Interfaces:**
- `ChoixPhotos({ maximum: number })` : client. Un `<input type="file" accept="image/jpeg,image/png,image/webp" multiple>` visible (sans `name`) ajoute des fichiers, dans la limite `min(maximum, 4)` ; une liste d'aperçus (`URL.createObjectURL`), chacun avec un champ texte `name="alt"` (libellé « Texte alternatif de la photo N »), un bouton « Retirer » ; un `<input type="file" name="photos" multiple hidden>` dont `files` est mis à jour par `DataTransfer` ; `URL.revokeObjectURL` au retrait et au démontage.
- Page `[id]` : `notFound()` si absente ; formulaire de publication (`modifierAnnonce.bind(null, id)`) ; section « Photos » : pour chaque photo, un aperçu (URL signée créée avec `supabase.storage.from(BUCKET_PHOTOS).createSignedUrls(chemins, DUREE_URL_PHOTO)`, affichée avec `unoptimized`), un formulaire de texte alternatif et un bouton « Retirer » protégé par `BoutonConfirme` ; formulaire d'ajout (`ajouterPhotos.bind(null, id)`, `encType` implicite `multipart/form-data` via `<form>` en `method="post"` — ne pas oublier `encType="multipart/form-data"`).

- [ ] **Step 1 :** écrire le composant `ChoixPhotos` et la page.
- [ ] **Step 2 :** `npx tsc --noEmit`, `npx eslint app components lib` sans erreur.
- [ ] **Step 3 :** vérification visuelle en copie isolée (voir tâche 11).

### Task 10 : pages publiques (rubrique, catégorie, galerie)

**Files:**
- Modify: `lib/content.ts` (ajouter `categorie` à `Annonce` et `ANNONCE_COLUMNS` ; ajouter `getPhotosAnnonce`)
- Modify: `app/annonces/page.tsx` (titre et catégorie)
- Modify: `app/annonces/[slug]/page.tsx` (catégorie, galerie)
- Modify: `app/layout.tsx` (lien de l'en-tête « Actualités et réalisations ») et `app/page.tsx` (section « Actualités et réalisations »)
- Modify: `app/globals.css` (classe `.galerie`)
- Modify: `tests/content.test.ts`

**Interfaces:**
- `export interface PhotoAnnonce { url: string; texteAlternatif: string }`
- `getPhotosAnnonce(annonceId: string): Promise<Result<PhotoAnnonce[]>>` : lit `annonce_photos` avec le client public `fresh: true`, puis `createSignedUrls` ; renvoie seulement les photos dont l'URL est créée.

- [ ] **Step 1 : tests** dans `tests/content.test.ts` : sans Supabase configuré, `getPhotosAnnonce` renvoie `{ ok: false, reason: 'not_configured' }` ; avec un `fetch` qui échoue, `unavailable`.
- [ ] **Step 2 : échec, puis implémentation.**
- [ ] **Step 3 :** pages publiques. La catégorie s'affiche sous le titre avec `libelleCategorie`. La galerie n'existe que si la liste de photos est non vide ; chaque image est dans une `<figure>`, avec `alt={texteAlternatif}`, `fill`, `unoptimized`, `sizes="(max-width: 40rem) 100vw, 32rem"`.
- [ ] **Step 4 :** `npx vitest run tests/content.test.ts` — réussi.

### Task 11 : spec, vérifications, rapport

**Files:**
- Modify: `docs/superpowers/specs/2026-12-10-ko-liggey-site-design.md` (section 7 : la règle sur la suppression, renvoyer à la spec du 11/12 ; section 8 : pages de modification ; section 10 : photos)
- Delete: `.superpowers/sdd/2026-12-11-suppression-formations-actualites/` (ledger de travail)

- [ ] **Step 1 :** `npx tsc --noEmit` ; `npx eslint app components lib` ; `npx vitest run`. Noter les résultats exacts.
- [ ] **Step 2 :** vérification visuelle en copie isolée, 1440 et 390 px, pages publiques (liste, détail sans photo, état vide) et pages du bureau (liste, modification, suppression de formation) avec données fictives ; supprimer la copie et les routes de test ensuite.
- [ ] **Step 3 :** lister les fichiers modifiés et les migrations créées, puis rendre le rapport avec ce qui reste à appliquer manuellement.
