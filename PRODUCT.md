# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router, TypeScript), Supabase (Postgres, RLS, authentification du bureau), déployable sur un hébergeur compatible Next.js. Choix confirmé dans le document de conception (`docs/superpowers/specs/2026-12-10-ko-liggey-site-design.md`).

## Users

- **Visiteurs** : personnes qui veulent comprendre ce qu'est l'association, lire les annonces, s'inscrire à une formation ou demander l'adhésion. Ils n'ont pas de compte.
- **Membres du bureau** : une petite équipe qui gère annonces, formations, demandes et invitations, depuis un navigateur ordinaire, avec un compte créé par l'administrateur du projet.

## Product Purpose

Présenter Ko Liggey, publier annonces et formations, recevoir les inscriptions et les demandes d'adhésion, sans compte public.

Succès : un visiteur comprend en quelques secondes ce qu'est l'association et comment s'inscrire ; le bureau traite une demande sans la chercher dans sa boîte de réception.

## Positioning

Une association qui se présente par une phrase : « Mon travail, ma dignité ». Le site ne vend rien, ne fait aucune promesse chiffrée et ne met en avant aucun partenaire.

## Operating Context

Les visiteurs arrivent surtout sur téléphone, parfois depuis un lien reçu par courriel (invitation d'adhésion). Les formations ont des dates précises et des places limitées. Le bureau travaille depuis un navigateur ordinaire, sans application.

## Capabilities and Constraints

- Pages publiques : accueil, présentation, annonces, formations avec leurs détails et leur formulaire d'inscription (sans compte), demande d'adhésion spontanée, adhésion sur invitation par courriel, mentions légales, confidentialité.
- Espace du bureau : connexion réservée, formations et formulaires, choix des participants, annonces, acceptation ou refus des demandes d'adhésion, invitations.
- Hors V1 : espace membre, cotisations, paiement en ligne, partenaires, attestations.
- Contraintes : aucune inscription publique ; WCAG 2.1 niveau AA ; RGPD (données hébergées en Europe) ; mobile d'abord.
- Termes à garder : « formation », « annonce », « adhésion », « bureau », « inscription ».
- Non décidé, à ne pas inventer : texte de présentation de l'association (« À FOURNIR » dans le code), photos des activités, responsable des données, mentions légales.

## Brand Commitments

- Slogan exact, affiché une seule fois sur l'accueil, en grand format : « Mon travail, ma dignité ».
- Le bleu-vert du logo (`#0097B2`) reste la couleur principale du site. Confirmé par le client.
- Le logo est utilisé tel quel, sans être redessiné.
- Le nom s'écrit « Ko Liggey » (avec un espace, comme sur le logo, à valider).

## Evidence on Hand

- Logo : `public/logo-ko-liggey.jpg`, JPEG 640 × 640 px, lettrage blanc sur fond bleu-vert plein. Une version vectorielle ou un PNG à fond transparent est annoncée, pas encore fournie.
- Aucune photo des activités. Ne pas en fabriquer ni en suggérer.
- Aucun témoignage, chiffre, partenaire, tarif ni référence. Ne pas en inventer.

## Product Principles

- Ne rien inventer : tout contenu manquant reste un emplacement « À FOURNIR », non publié.
- Dès la première vue, un visiteur voit le slogan, comprend ce qu'est l'association et trouve comment s'inscrire.
- Les demandes des personnes ne sont visibles que par le bureau.

## Accessibility & Inclusion

WCAG 2.1 niveau AA : contrastes suffisants, navigation complète au clavier, focus visible, texte lisible sur téléphone sans zoom.
