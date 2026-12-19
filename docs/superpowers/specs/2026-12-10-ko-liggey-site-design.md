# Site Ko Liggey : document de conception (V1)

Date : 10 décembre 2026
Statut : **proposition à approuver.** Aucun code, aucune création de projet avant l'accord du bureau.

Les points marqués **(mon choix)** sont des décisions que j'ai prises pour avancer. Vous pouvez les modifier. Les points marqués **(à décider)** attendent votre réponse.

---

## 1. Intention et pourquoi

Ko Liggey a besoin d'un site public pour se présenter, publier des annonces, présenter ses formations et recevoir deux types de demandes : une inscription à une formation, et une demande d'adhésion. Le bureau a besoin d'un espace privé pour gérer ces contenus et ces demandes au même endroit, au lieu de les traiter par courriel.

Slogan de l'association : **« Mon travail, ma dignité »**.

Le site a réussi si un visiteur comprend en quelques secondes ce qu'est l'association et comment s'inscrire, et si le bureau traite une demande sans la chercher dans sa boîte de réception. *(mon choix : critère de réussite)*

## 2. Périmètre

**Dans la V1 (décidé) :**

- Public : accueil avec le slogan, présentation de l'association, annonces, formations avec leurs détails, demande d'inscription à une formation (sans compte), demande d'adhésion spontanée, adhésion sur invitation par courriel.
- Espace privé du bureau : connexion réservée (pas de création publique de compte), gestion des formations, formulaires d'inscription adaptables par formation, choix des participants, gestion des annonces, acceptation ou refus des demandes d'adhésion, invitations par courriel.

**Hors V1 (décidé) :** espace membre et connexion des membres, cotisations, partenariats, cartes de membre, attestations de formation. Ces points ne sont pas construits en V1, même partiellement.

**Non-objectifs :** paiement en ligne (voir décision D3), publication des demandes aux visiteurs, fonctionnalités non citées dans le brief.

**Anti-objectifs :**
- Un design de modèle générique, ou qui ressemble à un site produit par une IA.
- Un logo, un texte, un fait ou une coordonnée inventés. Toute information manquante reste un emplacement « À FOURNIR », non publié.
- Collecter plus de données personnelles que nécessaire.

## 3. Contraintes

- Stack retenue par vous : Next.js avec TypeScript, Supabase, déploiement compatible Vercel.
- La connexion est réservée au bureau. Aucune création de compte publique. Les personnes qui font une demande n'ont pas de compte.
- Les demandes contiennent des données personnelles : le site doit respecter le RGPD. Les données sont hébergées dans une région européenne (Supabase et fonctions Vercel). *(mon choix)*
- Mobile d'abord, contrastes suffisants, navigation au clavier. Référence : WCAG 2.1 niveau AA.

## 4. Approche retenue

Vous avez choisi la base technique : Next.js avec TypeScript, Supabase et Vercel. Les autres options présentées sont écartées. Les choix d'architecture décrits ci-dessous sont les miens, et chacun est marqué comme tel.

## 5. Vérification du choix technique

| Besoin | Service qui le couvre | Point d'attention |
|---|---|---|
| Pages publiques rapides et bien référencées | Next.js, rendu côté serveur, hébergé sur Vercel | Aucun. |
| Design sur mesure | Next.js avec des styles propres | Aucun. |
| Formations, formulaires, annonces, demandes | Supabase (base PostgreSQL) | Toutes les tables ont la sécurité au niveau des lignes (RLS). |
| Connexion du bureau sans inscription publique | Supabase Auth | Désactiver les inscriptions publiques dans la configuration. Les comptes du bureau sont créés par invitation, côté serveur. |
| Droits du bureau | Table des membres du bureau et règles RLS | Dépend de la décision D1. La structure permet d'ajouter des fonctions plus tard. |
| Formulaires adaptés par formation | Tables des champs de formulaire et des réponses | Chaque demande garde la version du formulaire qui a été affichée. *(mon choix)* |
| Photos d'annonces et de formations | Supabase Storage | Lecture publique seulement pour les contenus publiés. |
| Invitation par courriel à adhérer | Lien à usage unique, envoyé par le serveur | **Ne pas utiliser l'invitation intégrée de Supabase Auth** : elle créerait un compte pour une personne qui ne doit pas en avoir. |
| Envoi des courriels | Service d'envoi externe (SMTP), à choisir (D6) | L'envoi intégré de Supabase est limité et prévu pour les tests. Il faut un service pour la production. |
| Protection contre les robots sur les formulaires publics | Cloudflare Turnstile (proposition, D7) | Gratuit. Évite le spam sur les formulaires publics. |
| Hébergement | Vercel | L'offre gratuite (Hobby) est réservée à un usage personnel et non commercial. Les conditions publiques ne disent rien sur les associations. À confirmer auprès de Vercel, ou plan payant (D5). |
| Sauvegardes et disponibilité | Supabase | L'offre gratuite met le projet en pause après une semaine d'activité faible, et n'inclut pas les sauvegardes quotidiennes. L'offre Pro (environ 25 $ par mois, à reconfirmer) inclut les sauvegardes quotidiennes et pas de pause. Pour des données personnelles, c'est le point le plus important (D5). |

**Conclusion :** la stack couvre toutes les fonctionnalités de la V1. Deux points demandent une décision avant la mise en production : l'offre Supabase (données personnelles, sauvegardes) et l'éligibilité de Vercel.

## 6. Comment les services s'articulent

```
Visiteur ──► Next.js (Vercel) : pages publiques
              │
              ├─ lit les annonces et formations publiées ──► Supabase (lecture publique limitée par RLS)
              │
              └─ envoie un formulaire ──► action serveur Next.js
                                          ├─ vérifie les champs et la protection anti-robots
                                          └─ écrit la demande ──► Supabase (clé serveur, jamais dans le navigateur)

Bureau ──► /connexion ──► Supabase Auth (session stockée dans des cookies)
        ──► /bureau ──► lit et écrit dans Supabase, limité aux membres du bureau par RLS

Invitation d'une personne à adhérer :
  bureau ──► serveur Next.js crée un jeton à usage unique (stocké haché)
         ──► service SMTP envoie le courriel avec le lien /adhesion/[jeton]
         ──► la personne remplit le formulaire ──► demande d'adhésion créée

Invitation d'un membre du bureau :
  bureau ──► serveur Next.js ──► Supabase Auth (invitation) ──► courriel via SMTP
```

**Règles de sécurité (mon choix) :**

- Aucune écriture directe depuis le navigateur vers les tables des demandes. Les demandes passent par le serveur, qui valide les champs et vérifie la protection anti-robots. Cela empêche le spam qui écrirait directement dans la base.
- La clé `service_role` de Supabase n'est utilisée que sur le serveur. Elle ne porte jamais le préfixe `NEXT_PUBLIC_`.
- RLS activé sur toutes les tables, sans exception.
- Variables d'environnement séparées pour les tests et la production.
- Le jeton d'invitation est stocké haché, valable 14 jours, à usage unique.

## 7. Modèle de données (V1)

- **annonces** (rubrique « Actualités et réalisations ») : titre, texte, catégorie (annonce, activité réalisée, formation terminée, autre réalisation), date, publiée (oui/non). *(mis à jour le 11/12/2026 : la photo unique devient une galerie, voir ci-dessous)*
- **annonce_photos** : publication, chemin dans le bucket privé `actualites`, texte alternatif obligatoire (1 à 300 caractères), date. Huit photos au plus par publication, quatre au plus par envoi, 5 Mo et JPEG, PNG ou WebP au plus. Lecture publique seulement si la publication est publiée. *(mon choix, détaillé dans la spec du 11/12/2026)*
- **formations** : titre, description, dates, lieu, date limite d'inscription, publiée, archivée. L'archivage ne supprime rien. La suppression reste possible, seulement à la demande explicite du bureau, avec confirmation et décompte des demandes liées qui seront aussi supprimées ; elle s'effectue dans une seule transaction. Ce point remplace l'ancienne règle « une formation archivée n'est jamais supprimée » : voir [la spec du 11/12/2026](2026-12-11-suppression-formations-actualites-design.md). *(mon choix)*
- **champs_formulaire** : formation, libellé, type (texte, choix, case à cocher, date), obligatoire, ordre. *(mon choix : ces quatre types)*
- **demandes_formation** : formation, version du formulaire, réponses, nom et courriel, statut (reçue, retenue, non retenue), date, consentement.
- **demandes_adhesion** : nom, courriel, message, statut (reçue, acceptée, refusée), origine (spontanée ou invitation).
- **invitations_adhesion** : courriel, jeton haché, date d'expiration, utilisée (oui/non), créée par.
- **membres_bureau** : personne, fonction. La fonction reste vide en V1 si D1 retient des droits identiques.

## 8. Pages

**Public :**

- `/` : accueil avec le slogan, présentation courte, dernières annonces, formations à venir.
- `/association` : présentation (texte à fournir).
- `/annonces` et `/annonces/[nom]` : rubrique intitulée « Actualités et réalisations » (les adresses restent `/annonces`). Chaque publication affiche sa catégorie et, si elle est publiée, sa galerie de photos.
- `/formations` et `/formations/[nom]` : détails et formulaire d'inscription.
- `/adherer` : demande d'adhésion spontanée.
- `/adhesion/[jeton]` : formulaire d'adhésion sur invitation.
- `/mentions-legales` : contenu à fournir, je ne l'inventerai pas.
- `/confidentialite` : texte à rédiger et faire valider (D2).

**Espace du bureau (connexion obligatoire) :**

- `/connexion`.
- `/bureau` : tableau de bord.
- `/bureau/annonces` : liste « Actualités et réalisations », création et publication.
- `/bureau/annonces/[id]` : modification d'une publication, catégorie, photos (ajout, aperçu, retrait, texte alternatif). *(ajouté le 11/12/2026)*
- `/bureau/formations` et l'éditeur de formulaire de chaque formation, avec la suppression de la formation en bas de page (confirmation et décompte des demandes liées). *(ajouté le 11/12/2026)*
- `/bureau/formations/[nom]/demandes` : consultation et choix des participants.
- `/bureau/adhesions` : acceptation, refus et invitations par courriel.

**Connexion du bureau (mon choix) :** courriel et mot de passe, avec double authentification si l'offre le permet. Pas de création publique.

## 9. Identité visuelle

**Ce qui a été reçu.** Une image du logo (JPEG 640 × 640 px, reçue le 10/12/2026) : un logo blanc « KO LIGGEY ASSOCIATION » sur un fond bleu-vert uni, avec un motif de cercles concentriques et une silhouette. Ce n'est pas une photo de l'association : aucune personne ni aucun lieu n'apparaît. Le logo écrit « KO LIGGEY » avec un espace, ce qui confirme l'orthographe du nom (à valider).

**Fichier du logo.** Le JPEG a un fond plein et ne convient pas à l'en-tête du site. Il faut une version vectorielle (SVG) ou un PNG à fond transparent. Elle n'a pas encore été fournie. Le logo sera utilisé tel quel, sans être redessiné.

**Palette proposée (tirée du logo).** Les couleurs mesurées sont approximatives : le JPEG est compressé. Le code exact doit être confirmé à partir du fichier officiel.

| Rôle | Couleur | Origine | Contraste |
|---|---|---|---|
| Bleu-vert de marque | `#0097B2` | logo (mesuré) | 3,46:1 sur blanc : grands textes et éléments graphiques seulement (pastille du logo, anneaux) |
| Bleu profond | `#005A66` | mon choix, dérivé du bleu-vert | 7,9:1 avec texte blanc : bandeau d'accueil, titres de page, boutons |
| Bleu profond (survol) | `#00434C` | mon choix | 11:1 avec texte blanc : survol des boutons |
| Bleu-vert foncé | `#00707F` | mon choix, dérivé du bleu-vert | 5,79:1 sur blanc : liens |
| Blanc | `#FFFFFF` | logo | formulaires, en-tête |
| Papier chaud | `#F6F2E9` | mon choix (chaleur du site) | fond des pages, 14:1 avec l'encre |
| Sable | `#ECE4D2` | mon choix | états vides, survol des boutons secondaires |
| Teinte claire | `#DCF0F3` | mon choix, dérivé du bleu-vert | titre des pages du bureau, première annonce mise en avant |
| Encre | `#12262B` | mon choix | 14 à 15,7:1 : texte courant, pied de page |

Règles d'usage (mon choix) :
- Pas de texte blanc sur le bleu-vert pour du texte courant. Pour du texte plus petit, utiliser le bleu-vert foncé.
- Sur le bleu-vert, le texte doit être en encre (4,54:1) ou en blanc en grand format (au moins 24 px).
- Le slogan « Mon travail, ma dignité » est affiché une seule fois, dans le bandeau principal de la page d'accueil, en grand format. Il n'apparaît ni dans l'en-tête ni dans le pied de page. *(mon choix)*

**Typographie (appliquée, deuxième passe du 11/12/2026).** Titres en Bodoni Moda, une serif à fort contraste qui rappelle les lettres « KO LIGGEY » du logo. Texte courant en Archivo. Dates, tarifs et chiffres en JetBrains Mono, seulement là où il s'agit de données. Les trois familles sont auto-hébergées dans `public/fonts/`.

**Composants (appliqués) :** bandeau d'accueil bleu profond, avec le logo qui déborde sur le papier ; titre de chaque page en panneau bleu profond, marqué d'anneaux concentriques inspirés de l'emblème ; listes à anneau (le marqueur reprend l'emblème) ; formulaires sur panneau blanc. Le motif d'anneaux n'apparaît qu'à deux endroits par page au maximum, et il est tiré de l'emblème, pas inventé.

**Interdits :** dégradés décoratifs, illustrations génériques, mise en page de modèle.

## 10. Accessibilité

- Contrastes conformes au niveau AA.
- Navigation complète au clavier.
- Messages d'erreur clairs sur les formulaires, avec le champ concerné nommé.
- Texte alternatif obligatoire pour chaque photo, saisi par le bureau (1 à 300 caractères). Les photos d'une publication non publiée ne sont jamais visibles du public. *(ajouté le 11/12/2026)*
- Relecture avec `/design:accessibility-review` avant la mise en production.

## 11. Décisions à prendre (vous)

Les parties du projet qui dépendent d'une décision ne seront pas construites avant votre réponse.

- **D1. Droits du bureau.** (A) Tous les membres du bureau ont les mêmes droits en V1, et les fonctions seront ajoutées plus tard. (B) Droits par fonction (présidence, secrétariat, trésorerie, coordination, communication) dès la V1. *Ma recommandation : A.*
- **D2. Données personnelles.** Qui est responsable dans l'association ? Combien de temps conserve-t-on les demandes non retenues ? Quel texte d'information accompagne les formulaires ? Je peux proposer une durée et un texte, mais leur validité juridique doit être confirmée par une personne compétente.
- **D3. Formations gratuites ou payantes ?** Si elles sont payantes, il faut un paiement en ligne, qui est hors V1. Je le proposerai pour une étape ultérieure.
- **D4. Maintenance.** Qui s'occupe du site après sa mise en ligne (une personne du bureau, un bénévole technique, un prestataire) ?
- **D5. Coûts d'hébergement.** Acceptez-vous l'offre Supabase Pro (environ 25 $ par mois, à reconfirmer) pour la production, afin d'avoir des sauvegardes et pas de pause ? Pour Vercel, faut-il demander à Vercel si l'offre gratuite est permise, ou prévoir une offre payante ? *Ma recommandation : Supabase Pro en production ; confirmer Vercel avant la mise en ligne.*
- **D6. Courriels.** Quelle adresse envoie les courriels (invitations, accusés) ? Veut-on un accusé de réception automatique à chaque demande, et un courriel quand une demande est retenue ou non ? Le choix du service d'envoi viendra ensuite.
- **D7. Protection contre les robots.** Acceptez-vous Cloudflare Turnstile sur les formulaires publics ? *Ma recommandation : oui.*
- **D8. Places limitées.** Les formations ont-elles un nombre de places maximal ? Si oui, le formulaire doit bloquer les inscriptions au-delà.
- **D9. Photos réelles.** Le logo ne montre ni personnes ni lieux. Avez-vous des photos des activités de l'association, et l'accord des personnes photographiées pour les publier ? Sans photos, le site reposera sur le logo, la palette et le texte.
- **D10. Palette.** Validez-vous la palette proposée à la section 9, ou souhaitez-vous une autre couleur d'accent ?

## 12. Hors V1

Espace membre et connexion des membres, cotisations, partenariats, cartes de membre, attestations de formation, paiement en ligne (sauf décision D3).

## 13. Lecture par un développeur (vérification)

Je me suis mis à la place d'un développeur qui doit planifier ce projet. Les questions qui me resteraient sont toutes couvertes par les décisions D1 à D8 ci-dessus. Je n'ai rien trouvé d'autre qui changerait le plan. Les points traités comme choix personnels sont signalés **(mon choix)**.

## 14. Étapes suivantes

1. Vous approuvez ce document, ou vous corrigez les points signalés.
2. Vous répondez aux décisions D1 à D10, et vous envoyez le logo en version vectorielle ou PNG transparent, ainsi que les photos des activités si vous en avez.
3. Je finalise l'identité visuelle (typographie, composants) une fois la palette validée.
4. Je rédige le plan détaillé, que vous approuvez.
5. Mise en œuvre étape par étape, avec tests.
