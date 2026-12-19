# Site Ko Liggey : plan d'implémentation (V1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construire la V1 du site de Ko Liggey : pages publiques (accueil, annonces, formations, demandes d'adhésion), inscriptions aux formations sans compte, et espace privé du bureau.

**Architecture:** Application Next.js (App Router, TypeScript) qui lit et écrit dans Supabase (PostgreSQL, Auth, RLS). Les visiteurs ne touchent jamais la base directement pour écrire : les demandes passent par des actions serveur qui valident les champs et vérifient la protection anti-robots. Le bureau se connecte avec Supabase Auth ; ses droits sont donnés par la table `membres_bureau` et les règles RLS.

**Tech Stack:** Next.js (dernière version stable), React, TypeScript, `@supabase/supabase-js`, `@supabase/ssr`, Vitest, Cloudflare Turnstile (protection anti-robots), Supabase CLI pour la migration locale.

**Spec:** `docs/superpowers/specs/2026-12-10-ko-liggey-site-design.md` (et les décisions données dans le message du 10/12/2026 : bureau aux droits identiques, places illimitées ou limitées avec liste d'attente, gratuit ou payant par formation, refus supprimé immédiatement, anti-robots accepté, Supabase Free, pas de déploiement).

**Mode de travail :** le dossier n'est pas un dépôt git. Pas de commit tant que vous ne le demandez pas ; je ne l'initialise pas moi-même.

## Global Constraints

- Next.js avec TypeScript ; Supabase Free pour commencer ; code compatible Vercel et Render (hébergeur choisi au déploiement).
- Aucune clé Supabase, aucun secret dans le code. Seul `.env.example` est écrit, avec des noms de variables et des valeurs vides.
- La clé `service_role` n'apparaît jamais dans le navigateur ni dans une variable `NEXT_PUBLIC_`.
- Aucune migration appliquée à un projet Supabase distant. Aucun déploiement. Aucun changement de forfait.
- Création publique de comptes désactivée. Les comptes du bureau sont créés par invitation, à la main, dans Supabase.
- Tous les membres du bureau ont les mêmes droits.
- Une demande refusée est supprimée immédiatement, avec ses données personnelles.
- Une invitation d'adhésion ne crée jamais de compte Supabase Auth.
- Aucun courriel n'est envoyé tant que le service d'envoi n'est pas configuré. Le code est prêt, l'envoi est désactivé.
- Slogan « Mon travail, ma dignité » : affiché une seule fois, dans le bandeau de la page d'accueil.
- Palette : `#0097B2` (marque, grands textes et éléments graphiques seulement), `#00707F` (boutons, liens, petits textes), `#12262B` (texte courant), `#E8F6F8` (fonds clairs), `#FFFFFF` (fond principal).
- Logo : le fichier fourni, utilisé tel quel. Aucun logo redessiné.
- Texte manquant : « À FOURNIR ». Rien n'est inventé sur l'association.
- Turnstile : sans clé secrète en production, la vérification échoue. En développement, les clés de test de Cloudflare sont utilisées.

## Review Focus

1. **Places épuisées :** la demande qui dépasse la capacité va en liste d'attente, jamais au-delà. Une formation sans capacité accepte toutes les demandes. Test : Task 2, `decideSeat`.
2. **Lien d'invitation invalide :** expiré, déjà utilisé ou falsifié, il est refusé sans afficher aucune donnée. Test : Task 2, `isInvitationUsable`.
3. **Saisie incorrecte :** champ obligatoire vide, date invalide, texte de plus de 2000 caractères, accents et apostrophes. L'erreur est affichée par champ et les valeurs saisies sont conservées. Test : Task 2, `validateRegistration`.
4. **Accès non autorisé :** un visiteur ou une personne sans droit de bureau ne voit ni `/bureau` ni les demandes. Test : Task 6 (redirection) et Task 8 (RLS sur la migration).
5. **Base indisponible ou non configurée :** les pages publiques affichent un message d'état, sans erreur 500. Test : Task 4, `getPublishedAnnonces` sans variables.

---

### Task 1 : Socle du projet

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`, `.env.example`
- Create: `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `lib/site.ts`
- Create: `public/logo-ko-liggey.jpg` (copie du logo fourni)

**Interfaces:**
- Produces: `lib/site.ts` exporte `siteConfig = { name: 'Ko Liggey', slogan: 'Mon travail, ma dignité' }`. `app/globals.css` définit les variables `--color-brand`, `--color-brand-dark`, `--color-ink`, `--color-tint`, `--color-white` avec les valeurs de la palette.

- [ ] **Step 1 : installer les dépendances**

Run : `npm install next@latest react@latest react-dom@latest` puis `npm install -D typescript @types/react @types/node vitest eslint eslint-config-next`
Expected : installation sans erreur, `package.json` contient `next`, `react`, `typescript`, `vitest`.

- [ ] **Step 2 : écrire les fichiers de configuration**

Créer les fichiers listés. `tsconfig.json` active `strict`. `.gitignore` ignore `node_modules`, `.next`, `.env*.local`. `.env.example` contient les noms : `NEXT_PUBLIC_SUPABASE_URL=`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=`, `SUPABASE_SERVICE_ROLE_KEY=`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY=`, `TURNSTILE_SECRET_KEY=`, `NEXT_PUBLIC_SITE_URL=`.

- [ ] **Step 3 : écrire la page d'accueil et le socle**

`app/layout.tsx` : langue `fr`, en-tête avec le logo (`/logo-ko-liggey.jpg`, largeur fixe), navigation vers Association, Annonces, Formations, Adhérer, pied de page sans slogan. `app/page.tsx` : bandeau principal avec le slogan (une seule fois), présentation « À FOURNIR », sections vides avec un état vide. Taille de texte minimale 16 px, cibles tactiles d'au moins 44 px.

- [ ] **Step 4 : vérifier**

Run : `npm run build`
Expected : build réussi, aucune erreur TypeScript.

---

### Task 2 : Logique métier pure (TDD)

**Files:**
- Create: `lib/registration.ts`, `lib/seats.ts`, `lib/invitation.ts`, `lib/slug.ts`
- Test: `tests/registration.test.ts`, `tests/seats.test.ts`, `tests/invitation.test.ts`, `tests/slug.test.ts`

**Interfaces:**
- Produces:
  - `type FieldType = 'text' | 'choice' | 'checkbox' | 'date'`
  - `interface FormField { id: string; label: string; type: FieldType; required: boolean; options?: string[] }`
  - `validateRegistration(fields: FormField[], values: Record<string, unknown>): { ok: true; data: Record<string, string | boolean> } | { ok: false; errors: Record<string, string>; values: Record<string, unknown> }`
  - `decideSeat(capacity: number | null, confirmedCount: number): 'confirmed' | 'waitlist'`
  - `createInvitationToken(): { token: string; tokenHash: string }`
  - `hashToken(token: string): string`
  - `isInvitationUsable(inv: { tokenHash: string; expiresAt: Date; usedAt: Date | null }, presentedToken: string, now: Date): boolean`
  - `slugify(title: string): string`
  - `MAX_TEXT_LENGTH = 2000`

- [ ] **Step 1 : écrire les tests qui échouent**

`tests/seats.test.ts` :
```ts
import { describe, it, expect } from 'vitest';
import { decideSeat } from '@/lib/seats';
describe('decideSeat', () => {
  it('accepte sans limite', () => expect(decideSeat(null, 500)).toBe('confirmed'));
  it('accepte tant qu il reste une place', () => expect(decideSeat(2, 1)).toBe('confirmed'));
  it('met en attente quand la capacité est atteinte', () => expect(decideSeat(2, 2)).toBe('waitlist'));
  it('met en attente avec zéro place', () => expect(decideSeat(0, 0)).toBe('waitlist'));
});
```

`tests/registration.test.ts` : cas à couvrir : champ obligatoire vide → erreur sur ce champ ; date `2026-02-30` → erreur ; texte de 2001 caractères → erreur ; `Zoé d'Ange` accepté et conservé ; choix hors liste → erreur ; case cochée obligatoire non cochée → erreur ; valeurs saisies renvoyées en cas d'erreur.

`tests/invitation.test.ts` : `createInvitationToken` renvoie un `token` d'au moins 40 caractères et `tokenHash` = `hashToken(token)` ; token expiré → false ; `usedAt` renseigné → false ; mauvais token → false ; bon token, non utilisé, non expiré → true.

`tests/slug.test.ts` : `slugify('Mon travail, ma dignité')` = `'mon-travail-ma-dignite'`.

- [ ] **Step 2 : lancer les tests**

Run : `npx vitest run`
Expected : FAIL, modules introuvables.

- [ ] **Step 3 : implémenter les quatre modules**

- `decideSeat` : `capacity === null` → `confirmed` ; sinon `confirmedCount < capacity` → `confirmed`, sinon `waitlist`.
- `validateRegistration` : parcourt les champs dans l'ordre ; `checkbox` obligatoire doit valoir `true` ; `date` au format `YYYY-MM-DD` et date réelle ; `choice` dans `options` ; chaînes tronquées et rejetées au-delà de `MAX_TEXT_LENGTH`, espaces de début et de fin retirés.
- `createInvitationToken` : `randomBytes(32).toString('base64url')` ; `hashToken` : SHA-256 hexadécimal (`node:crypto`) ; comparaison du hash avec `timingSafeEqual`.
- `slugify` : minuscules, décomposition Unicode (`normalize('NFD')`), suppression des diacritiques, tirets à la place des caractères non alphanumériques.

- [ ] **Step 4 : lancer les tests**

Run : `npx vitest run`
Expected : PASS, tous les tests.

---

### Task 3 : Base de données et sécurité (migration SQL)

**Files:**
- Create: `supabase/migrations/0001_ko_liggey_v1.sql`
- Create: `supabase/config.toml` (généré par `npx supabase init`, sans modification)

**Interfaces:**
- Produces: tables `annonces`, `formations`, `champs_formulaire`, `demandes_formation`, `demandes_adhesion`, `invitations_adhesion`, `membres_bureau` ; fonction `est_membre_bureau()` ; fonction `add_board_member(p_email text)`.

- [ ] **Step 1 : écrire la migration**

Tables, colonnes clés :
- `annonces` : `id uuid pk`, `slug text unique`, `titre text`, `texte text`, `publiee boolean default false`, `created_at timestamptz`.
- `formations` : `id uuid pk`, `slug text unique`, `titre text`, `description text`, `dates_texte text`, `lieu text`, `date_limite date null`, `gratuite boolean default true`, `prix_texte text null`, `capacite int null check (capacite is null or capacite >= 0)`, `publiee boolean default false`, `archivee boolean default false`.
- `champs_formulaire` : `id uuid pk`, `formation_id uuid references formations on delete cascade`, `libelle text`, `type text check (type in ('text','choice','checkbox','date'))`, `obligatoire boolean`, `options text[] null`, `ordre int`.
- `demandes_formation` : `id uuid pk`, `formation_id uuid references formations on delete cascade`, `formulaire_version int`, `reponses jsonb`, `nom text`, `courriel text`, `statut text check (statut in ('reçue','retenue','liste_attente'))`, `created_at timestamptz`. Le refus supprime la ligne.
- `demandes_adhesion` : `id uuid pk`, `nom text`, `courriel text`, `message text`, `statut text check (statut in ('reçue','acceptée'))`, `origine text check (origine in ('spontanée','invitation'))`, `invitation_id uuid null`, `created_at timestamptz`. Le refus supprime la ligne.
- `invitations_adhesion` : `id uuid pk`, `courriel text`, `token_hash text unique`, `expires_at timestamptz`, `used_at timestamptz null`, `created_by uuid`, `created_at timestamptz`.
- `membres_bureau` : `user_id uuid pk references auth.users on delete cascade`, `created_at timestamptz`.

Fonctions :
- `est_membre_bureau()` : `security definer`, `set search_path = ''`, renvoie `exists (select 1 from public.membres_bureau where user_id = auth.uid())`.
- `add_board_member(p_email text)` : `security definer`, `set search_path = ''`, insère dans `membres_bureau` l'utilisateur dont `auth.users.email = p_email`. Révoqué pour `public`, `anon`, `authenticated` ; réservé à l'éditeur SQL et au rôle `service_role`.

RLS : activée sur toutes les tables.
- `annonces` : `select` pour `anon` et `authenticated` si `publiee` ; `all` si `est_membre_bureau()`.
- `formations` : `select` pour `anon` et `authenticated` si `publiee and not archivee` ; `all` si `est_membre_bureau()`.
- `champs_formulaire` : `select` pour `anon` si la formation parente est publiée et non archivée ; `all` si `est_membre_bureau()`.
- `demandes_formation`, `demandes_adhesion`, `invitations_adhesion` : aucun accès pour `anon` ; `select`, `update`, `delete` si `est_membre_bureau()`. Pas de `insert` pour les rôles publics : les écritures publiques passent par le serveur (`service_role`).
- `membres_bureau` : `select` si `est_membre_bureau()`.

Index : `unique(slug)` sur annonces et formations ; `token_hash` unique.

- [ ] **Step 2 : vérifier la migration sur une instance locale**

Run : `npx supabase init` puis `npx supabase start` (Docker requis), puis `npx supabase db reset`.
Expected : migration appliquée sans erreur.
Si Docker n'est pas démarré : le signaler dans le rapport final, et ne pas considérer la migration comme vérifiée.

- [ ] **Step 3 : vérifier les règles d'accès**

Dans l'instance locale, avec `psql` ou l'éditeur SQL : connecté en `anon`, `select * from demandes_formation` renvoie zéro ligne sans erreur ; `select * from annonces where publiee = false` renvoie zéro ligne ; `select add_board_member('x@example.invalid')` est refusé pour `anon`.
Expected : résultats conformes. Noter le résultat dans le rapport.

---

### Task 4 : Accès aux données

**Files:**
- Create: `lib/env.ts`, `lib/supabase/server.ts`, `lib/supabase/public.ts`, `lib/supabase/admin.ts`, `lib/content.ts`
- Test: `tests/content.test.ts`

**Interfaces:**
- Produces:
  - `type Result<T> = { ok: true; data: T } | { ok: false; reason: 'not_configured' | 'unavailable' }`
  - `getPublishedAnnonces(): Promise<Result<Annonce[]>>`, `getAnnonce(slug: string): Promise<Result<Annonce | null>>`
  - `getPublishedFormations(): Promise<Result<Formation[]>>`, `getFormation(slug: string): Promise<Result<{ formation: Formation; champs: FormField[] } | null>>`
  - `lib/supabase/admin.ts` commence par `import 'server-only'`. Il est seul à lire `SUPABASE_SERVICE_ROLE_KEY`.

- [ ] **Step 1 : test qui échoue**

`tests/content.test.ts` : sans `NEXT_PUBLIC_SUPABASE_URL`, `getPublishedAnnonces()` renvoie `{ ok: false, reason: 'not_configured' }` sans lever d'exception. Avec une URL factice, un client qui échoue renvoie `unavailable`.

- [ ] **Step 2 : lancer le test**

Run : `npx vitest run tests/content.test.ts`
Expected : FAIL.

- [ ] **Step 3 : implémenter**

`lib/env.ts` lit les variables et indique si Supabase est configuré. `lib/supabase/public.ts` crée un client avec la clé anonyme. `lib/supabase/server.ts` crée un client `@supabase/ssr` avec les cookies de la requête. `lib/supabase/admin.ts` crée le client `service_role`. `lib/content.ts` encapsule les lectures publiques ; toute erreur est convertie en `unavailable`, jamais relancée jusqu'à la page.

- [ ] **Step 4 : lancer le test**

Run : `npx vitest run`
Expected : PASS.

---

### Task 5 : Pages publiques

**Files:**
- Create: `app/association/page.tsx`, `app/annonces/page.tsx`, `app/annonces/[slug]/page.tsx`, `app/formations/page.tsx`, `app/formations/[slug]/page.tsx`, `app/formations/[slug]/actions.ts`, `app/adherer/page.tsx`, `app/adherer/actions.ts`, `app/adhesion/[token]/page.tsx`, `app/adhesion/[token]/actions.ts`, `app/mentions-legales/page.tsx`, `app/confidentialite/page.tsx`
- Create: `components/Header.tsx`, `components/Footer.tsx`, `components/DynamicFields.tsx`, `components/Turnstile.tsx`, `components/EtatVide.tsx`
- Modify: `app/page.tsx` (accueil réel : dernières annonces et formations à venir)

**Interfaces:**
- Consumes: `lib/content.ts`, `lib/registration.ts` (`validateRegistration`), `lib/invitation.ts`, `lib/turnstile.ts` (`verifyTurnstile(token: string, ip: string | null): Promise<boolean>`, Task 7).
- Produces:
  - `submitRegistration(formationSlug: string, formData: FormData): Promise<{ ok: true } | { ok: false; errors: Record<string, string>; values: Record<string, unknown> } | { ok: false; error: 'closed' | 'unavailable' | 'captcha' }>`
  - `submitMembershipRequest(formData: FormData)` et `acceptInvitation(token: string, formData: FormData)`, même type de retour.

Règles :
- La demande d'inscription crée une ligne `demandes_formation` avec `statut` = `reçue`. Le bureau choisit ensuite les participants (Task 6). `decideSeat` n'est pas appliqué à la soumission : il sert à l'attribution par le bureau.
- Un message de confirmation dit : « Votre demande a bien été reçue. Le bureau choisit les participants. » Il ne promet aucun courriel.
- Formations non publiées ou archivées : `closed`, page 404.
- Prix affiché : si `gratuite` : « Gratuite » ; sinon `prix_texte` ou « À FOURNIR ».
- Le bouton d'envoi est désactivé pendant l'envoi (`useFormStatus`).
- Chaque erreur est liée à son champ (`aria-describedby`), le premier champ en erreur reçoit le focus.
- Les actions utilisent le client `service_role` uniquement après validation et vérification anti-robots.

- [ ] **Step 1 : implémenter les pages et les actions**

Les règles de fermeture (formation non publiée ou archivée) sont déjà couvertes par la RLS (Task 3) ; l'action renvoie `closed` si la lecture de la formation ne renvoie rien.

Suivre les règles ci-dessus. Pages en Server Components ; formulaires en Client Components seulement pour le bouton et le widget Turnstile.

- [ ] **Step 2 : vérifier**

Run : `npm run build`
Expected : build réussi. Les pages publiques s'affichent avec l'état vide quand Supabase n'est pas configuré (vérifié à la Task 8).

---

### Task 6 : Espace du bureau

**Files:**
- Create: `proxy.ts` (rafraîchissement de session et protection de `/bureau`)
- Create: `app/connexion/page.tsx`, `app/connexion/actions.ts`
- Create: `app/bureau/layout.tsx`, `app/bureau/page.tsx`
- Create: `app/bureau/annonces/page.tsx`, `app/bureau/annonces/actions.ts`
- Create: `app/bureau/formations/page.tsx`, `app/bureau/formations/actions.ts`
- Create: `app/bureau/formations/[id]/page.tsx` (champs du formulaire, gratuit ou payant, capacité, publier, archiver)
- Create: `app/bureau/formations/[id]/demandes/page.tsx`, `app/bureau/formations/[id]/demandes/actions.ts`
- Create: `app/bureau/adhesions/page.tsx`, `app/bureau/adhesions/actions.ts`
- Create: `lib/auth.ts`

**Interfaces:**
- Produces:
  - `requireBoard(): Promise<{ userId: string }>` : redirige vers `/connexion` si la session est absente ou si `est_membre_bureau()` est faux.
  - `retenirDemande(formationId: string, demandeId: string, statut: 'retenue' | 'liste_attente')`, pour attribution avec `decideSeat` pour le compteur des `retenue`.
  - `refuserDemande(kind: 'formation' | 'adhesion', id: string)` : supprime la ligne.
  - `accepterAdhesion(id: string)` : statut `acceptée`.
  - `creerInvitation(courriel: string): Promise<{ lien: string }>` : crée une ligne `invitations_adhesion` avec `createInvitationToken()`, renvoie le lien `NEXT_PUBLIC_SITE_URL/adhesion/<token>` à copier. Pas d'envoi de courriel tant que `lib/mail.ts` n'est pas configuré.
  - Ajout d'un membre du bureau : hors de l'interface. Il se fait dans Supabase (invitation du compte, puis `select add_board_member('...')`), décrit dans le README (Task 7).

Règles :
- Tous les membres ont les mêmes droits.
- La capacité est saisie comme nombre ou laissée vide (illimitée).
- Les champs du formulaire sont modifiables à tout moment ; chaque demande garde `formulaire_version`.
- Refus : `refuserDemande` supprime la ligne et ne laisse aucune trace de données personnelles.
- Les requêtes du bureau passent par le client de session (RLS). Seules les écritures publiques et la création d'invitations utilisent `service_role`.

- [ ] **Step 1 : test de `retenirDemande`**

Test pur : pour une formation de capacité 2 avec 2 `retenue`, une troisième demande demandée en `retenue` est refusée par la règle et reste en `liste_attente`. La règle est `decideSeat` (Task 2) appelée sur le nombre de `retenue`. Ajouter ce test à `tests/seats.test.ts`.

- [ ] **Step 2 : implémenter**

`proxy.ts` : rafraîchit la session `@supabase/ssr` et redirige `/bureau/*` vers `/connexion` sans session. `requireBoard` vérifie aussi `est_membre_bureau()`, car le proxy ne suffit pas.

- [ ] **Step 3 : vérifier**

Run : `npm run build` et `npx vitest run`
Expected : build réussi, tests PASS.

---

### Task 7 : Protection anti-robots, courriels en attente, documentation

**Files:**
- Create: `lib/turnstile.ts`, `lib/mail.ts`
- Create: `README.md`
- Test: `tests/turnstile.test.ts`, `tests/mail.test.ts`

**Interfaces:**
- Produces:
  - `verifyTurnstile(token: string, ip: string | null): Promise<boolean>` : sans `TURNSTILE_SECRET_KEY` : `false` en production, `true` en développement avec un avertissement dans la console. Avec une clé : appel à l'API `siteverify` de Cloudflare.
  - `sendMail(input: { to: string; subject: string; text: string }): Promise<{ sent: false; reason: 'not_configured' }>` : renvoie toujours `not_configured` tant que le service n'est pas choisi. Le code de branchement est prêt, sans fournisseur choisi.

- [ ] **Step 1 : tests**

`tests/turnstile.test.ts` : `NODE_ENV=production` sans clé → `false` ; `NODE_ENV=development` sans clé → `true`. `tests/mail.test.ts` : `sendMail` renvoie `{ sent: false, reason: 'not_configured' }`.

- [ ] **Step 2 : implémenter**

Les deux modules suivent la spécification ci-dessus. Pas de fournisseur de courriel branché.

- [ ] **Step 3 : écrire le README**

Sections : installation (`npm install`, copier `.env.example` en `.env.local`), création du projet Supabase (Free) et des variables, désactivation des inscriptions publiques dans Supabase Auth, application de la migration (`npx supabase db push` seulement sur une instance choisie par vous), création des comptes du bureau (invitation dans Supabase puis `select add_board_member('...')`), clés Turnstile de test pour le développement, points ouverts (responsable des données à désigner avant la production, service d'envoi à choisir, hébergeur à choisir, durée de conservation des demandes acceptées).

- [ ] **Step 4 : lancer les tests**

Run : `npx vitest run`
Expected : PASS.

---

### Task 8 : Vérification finale

- [ ] **Step 1 : tests et qualité**

Run : `npx vitest run`, `npm run lint`, `npx tsc --noEmit`, `npm run build`
Expected : tout passe. Noter toute erreur dans le rapport.

- [ ] **Step 2 : vérifier les parcours dans le navigateur**

Avec Playwright (si disponible) : `npm run start` ; accueil en mobile (375 px) et bureau (1280 px) ; `/bureau` sans session redirige vers `/connexion` ; pages publiques sans Supabase affichent l'état vide, sans erreur 500. Captures dans le dossier scratchpad.

- [ ] **Step 3 : revues**

Run : `/design:accessibility-review` sur les pages publiques ; `/claude-security:claude-security` sur les formulaires et l'espace du bureau ; `/superpowers:requesting-code-review` ; `/superpowers:verification-before-completion`.

- [ ] **Step 4 : rapport**

Lister ce qui fonctionne, ce qui a été vérifié (et comment), ce qui n'a pas pu l'être (ex. Docker non démarré, Playwright non disponible, Context7 non autorisé), et les points qui restent à décider : responsable des données, service d'envoi, hébergeur, maintenance (D4), photos (D9), durée de conservation des demandes acceptées (D2).
