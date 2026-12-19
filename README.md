# Ko Liggey — site de l’association

Site de l’association Ko Liggey : annonces, formations avec demande d’inscription, demande d’adhésion, et espace du bureau.
Technique : Next.js (App Router, TypeScript), Supabase (base Postgres, RLS, authentification du bureau uniquement), déployable sur un hébergeur compatible Next.js.

Aucun compte public n’existe. Les visiteurs ne voient jamais les demandes ni les données du bureau.

## Installation

Prérequis : Node.js récent (le projet est testé avec Node 24).

```bash
npm install
cp .env.example .env.local      # sous Windows (PowerShell) : Copy-Item .env.example .env.local
npm run dev                     # http://localhost:3000
```

Commandes utiles :

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm test` | Tests unitaires et tests de la migration (`vitest run`). Les tests d’intégration Supabase sont ignorés sans instance locale (voir plus bas). |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Vérification des types |
| `npm run build` puis `npm run start` | Production locale |

**Important :** les variables `NEXT_PUBLIC_*` sont figées au moment du `npm run build`. Un build fait sans `NEXT_PUBLIC_TURNSTILE_SITE_KEY` ne l’affichera pas, même si le serveur la reçoit au démarrage : le formulaire et le serveur ne sont alors plus d’accord et le widget ne se charge pas. Renseignez ces variables avant le build.

## Variables d’environnement

Les valeurs sont dans `.env.local`, jamais dans le code ni dans Git.

| Variable | Où | Usage |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | navigateur et serveur (figée au build) | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | navigateur et serveur (figée au build) | Clé publique (anon), soumise à la RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | serveur uniquement | Écritures publiques (demandes) et création d’invitations. **Ne jamais la préfixer par `NEXT_PUBLIC_`.** |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | navigateur (figée au build) | Clé du widget anti-robots |
| `TURNSTILE_SECRET_KEY` | serveur uniquement | Vérification anti-robots. Sans elle, en production, toutes les demandes sont refusées. |
| `NEXT_PUBLIC_SITE_URL` | serveur | Adresse publique du site, utilisée dans les liens d’invitation |
| `SITE_TIMEZONE` | serveur | Fuseau horaire des dates de formation (voir ci-dessous). Vide = UTC. |

Sans les clés Supabase, les pages publiques affichent l’état « Les informations ne sont pas disponibles pour le moment », sans erreur, et `/connexion` ne peut pas fonctionner.

## Déploiement automatique sur Vercel

Le workflow `.github/workflows/vercel-production.yml` déploie en production à chaque push sur `main`, via Vercel CLI et sans intégration GitHub native de Vercel.

1. Depuis le dossier du projet, exécuter `npx vercel login`, puis `npx vercel link`. Créer ou sélectionner le projet Vercel qui hébergera le site.
2. Dans Vercel, renseigner les variables d’environnement de production listées ci-dessus.
3. Créer un jeton Vercel limité à ce projet. Copier `orgId` et `projectId` depuis `.vercel/project.json`, puis ajouter ces trois secrets dans GitHub, sous *Settings → Secrets and variables → Actions* : `VERCEL_TOKEN`, `VERCEL_ORG_ID` et `VERCEL_PROJECT_ID`.
4. Committer et pousser le workflow sur `main`. Vérifier le résultat dans l’onglet *Actions* du dépôt.

Ne pas committer le jeton Vercel ni le dossier `.vercel/`. Ne pas connecter également ce projet à l’intégration Git Vercel : cela pourrait déclencher un second déploiement à chaque push.

## Fuseau horaire des formations

Les dates de début et les dates limites d’inscription sont des jours, comparés au jour courant **dans le fuseau du site**.

- `SITE_TIMEZONE` attend un fuseau au format IANA, « Région/Ville ». Sa valeur par défaut est **UTC** lorsqu’elle est vide.
- Le site ne déduit jamais le fuseau du pays ou de la machine : le choix revient à l’association.
- Une valeur invalide donne UTC et un avertissement dans la console du serveur.
- Une formation **sans date de début** reste affichée dans « Formations à venir ». Une formation avec une date de début passée n’y apparaît plus.
- Une formation **sans date limite** reste ouverte aux demandes, même si sa date de début est passée : la date limite reste le seul critère de fermeture des inscriptions.

## Créer le projet Supabase (forfait Free)

1. Créer un projet sur supabase.com, forfait **Free**, avec la région de votre choix.
2. Dans les clés d’API du projet (menu *Project Settings*), copier l’URL dans `NEXT_PUBLIC_SUPABASE_URL` et la clé **publishable** dans `NEXT_PUBLIC_SUPABASE_ANON_KEY` de `.env.local`. Le nom `ANON_KEY` est conservé par le code : il accepte la clé publishable (appelée `anon` dans l’ancienne interface). Copier la clé **secrète** (`secret`, ou `service_role` dans l’ancienne interface) dans `SUPABASE_SERVICE_ROLE_KEY`, côté serveur uniquement. Ne jamais coller ces valeurs dans un message ni dans le dépôt.
3. Dans *Authentication → Sign In / Providers → Email*, **désactiver** « Allow new users to sign up ». Il n’y a ainsi aucune inscription publique. (La configuration locale `supabase/config.jsonc` fait de même, avec `enable_signup = false`.)
4. Appliquer les migrations, **dans cet ordre**, sur **une instance que vous choisissez** : `supabase/migrations/0001_ko_liggey_v1.sql`, puis `0002_actions_atomiques.sql`, puis `0003_invitation_atomique.sql`, puis `0004_date_debut.sql` :
   - soit en collant chaque fichier dans *SQL Editor* du tableau de bord, puis en l’exécutant ;
   - soit avec la CLI : `npx supabase link --project-ref <référence>` puis `npx supabase db push`.

   Ne pas les appliquer à un projet de production sans l’avoir validé.

## Vérification locale (Docker Desktop requis)

La CLI Supabase est une dépendance de développement (`supabase`). Le dossier `supabase/` contient déjà `config.jsonc` et les migrations.

```bash
npx supabase start      # télécharge les images Docker au premier lancement, puis applique les migrations 0001 à 0004
npx supabase db reset   # repart d’une base vide et réapplique les migrations
npx supabase stop       # arrête la pile locale
```

Les tests d’intégration (`tests/integration/supabase-local.test.ts`) vérifient, sur cette instance réelle, les droits d’accès (RLS, fonctions, visiteur, compte non membre, membre), la concurrence des places et des invitations, l’atomicité de l’enregistrement d’une formation et la désactivation des inscriptions publiques. Ils ne tournent que si trois variables sont définies pour la session, avec les valeurs affichées par `npx supabase status` :

```powershell
$env:SUPABASE_LOCAL_URL = 'http://127.0.0.1:54321'
$env:SUPABASE_LOCAL_ANON_KEY = '<ANON_KEY affichée par npx supabase status>'
$env:SUPABASE_LOCAL_SERVICE_ROLE_KEY = '<SERVICE_ROLE_KEY affichée par npx supabase status>'
npx vitest run tests/integration
```

Ces tests refusent toute adresse qui n’est pas `127.0.0.1` ou `localhost`. Ils créent des comptes et des données de test **dans la base locale uniquement** ; `npx supabase db reset` les efface. Ne copiez jamais ces clés dans un fichier du dépôt.

## Créer un compte du bureau

Tous les membres du bureau ont les mêmes droits. Un compte n’est créé que par un administrateur du projet Supabase.

1. Dans *Authentication → Users*, cliquer sur **Add user → Create new user** : saisir le courriel et un mot de passe temporaire robuste, puis cocher **Auto Confirm User**.
   Le site n’a pas de page pour définir un mot de passe à partir d’un lien d’invitation : cette méthode est celle de la V1.
2. Dans *SQL Editor*, déclarer la personne comme membre du bureau :

   ```sql
   select add_board_member('courriel@exemple.fr');
   ```

3. La personne se connecte sur `/connexion`. Le changement de mot de passe se fait depuis le tableau de bord Supabase, car l’interface n’en propose pas encore.

Retirer un membre :

```sql
delete from public.membres_bureau
where user_id = (select id from auth.users where email = 'courriel@exemple.fr');
```

## Lien d’invitation à l’adhésion

Le bureau crée une invitation depuis la page des adhésions. Le lien a la forme `NEXT_PUBLIC_SITE_URL/invitation/<jeton>` et expire après **14 jours**.

- Le jeton fait 256 bits. La base ne stocke que son empreinte SHA-256, jamais le jeton.
- Le lien est à **usage unique** : il est consommé quand la demande d’adhésion est acceptée. Tant qu’il n’est pas utilisé, il reste valable jusqu’à son expiration.
- `/invitation/<jeton>` valide le lien, pose le jeton dans un cookie `ko_invitation` (httpOnly, `SameSite=Lax`, `Secure` en production, limité à `/adhesion`, valable 30 minutes), puis redirige vers `/adhesion`. Le jeton n’apparaît donc plus dans l’adresse de la page ni dans les requêtes vers les ressources tierces (Turnstile).
- La réponse de `/invitation/<jeton>` envoie `Referrer-Policy: no-referrer`. Les autres pages utilisent la valeur par défaut des navigateurs, `strict-origin-when-cross-origin`.
- Le lien reste visible dans l’historique du navigateur et dans les journaux du serveur hébergeur : c’est le propre d’un lien envoyé par courriel.

## Anti-robots (Cloudflare Turnstile)

- En développement, laisser `NEXT_PUBLIC_TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY` vides : la vérification est ignorée avec un avertissement dans la console.
- Pour tester le widget, utiliser les clés de test publiées par Cloudflare (voir sa documentation « Testing »). Ne jamais les mettre en production.
- En production, sans `TURNSTILE_SECRET_KEY`, toutes les demandes sont refusées : c’est volontaire.
- Le widget se charge en mode `explicit` : le script appelle `onReady` quand il est chargé, sans interrogation répétée. Si le script ne se charge pas, un message le signale au visiteur.
- Vérifié avec les clés de test publiques de Cloudflare sur une version de production locale. Pas encore vérifié avec vos clés réelles.

## Courriels

`lib/mail.ts` est un point d’envoi unique qui **n’envoie rien** tant qu’un service n’est pas branché. Une invitation d’adhésion est donc affichée une fois au bureau, qui la copie et la transmet lui-même.

## Sécurité : éléments en place

- Toutes les tables ont la RLS. Les visiteurs ne lisent que les annonces et formations publiées ; ils ne lisent jamais les demandes, les invitations ni les membres du bureau.
- Les écritures publiques (demandes, invitations) passent par le serveur avec la clé `service_role`, jamais côté navigateur.
- Les actions du bureau vérifient le compte et l’appartenance au bureau côté serveur, à chaque action.
- Les adresses courriel refusent les caractères qui changeraient un lien `mailto:` (`? & = / , ; :`, etc.).
- En-têtes : `X-Frame-Options: DENY` et `X-Content-Type-Options: nosniff` sur toutes les pages.
- Lectures publiques gardées 60 secondes (`lib/supabase/public.ts`) ; la décision d’inscription relit la formation sans cache.

## Points ouverts avant la production

Ces décisions reviennent à l’association. Le code ne les tranche pas.

- **Responsable des données** à désigner, et mentions légales et politique de confidentialité à rédiger par l’association (D2). La page de confidentialité est un texte à rédiger.
- **Durée de conservation** des demandes d’adhésion acceptées (D2). Les demandes refusées sont supprimées immédiatement.
- **Hébergeur** à choisir (D5). Supabase Free se met en pause après une semaine sans activité et n’a pas de sauvegardes quotidiennes ; l’usage de Vercel Hobby est réservé à un usage personnel non commercial. Il faut vérifier l’offre adaptée à une association.
- **Service d’envoi de courriels** à choisir, avec l’adresse d’expédition et les courriels de confirmation (D6).
- **Photos** des activités : aucune n’a été fournie, aucune n’est publiée (D9).
- **Maintenance** du site et responsable désigné (D4).
- **Fuseau horaire** des formations : à choisir pour `SITE_TIMEZONE` (le défaut UTC n’est pas le fuseau de l’association).
- **Inscriptions publiques** : à désactiver dans le tableau de bord de votre projet Supabase (voir la création du projet). La configuration locale ne suffit pas.
- **Capacité des formations** : la règle est appliquée dans la base (verrou sur la formation, fonction `retenir_demande`) et testée sur une instance Supabase locale. Reste à appliquer les migrations sur votre instance et à vérifier que la concurrence s’y comporte de la même façon.
- **Suppression** : les boutons « Refuser et supprimer » ne demandent pas de confirmation. Un clic accidentel est irréversible.
- **Limitation de débit** : aucune limite applicative sur les formulaires publics ; Turnstile et les limites de Supabase Auth en tiennent lieu. Une protection supplémentaire peut être nécessaire si le site est attaqué par spam.
- **Politique de sécurité du contenu (CSP)** non définie : à ajouter si l’association le juge nécessaire.
"# Association-Ko-Liggey-Officielle" 
