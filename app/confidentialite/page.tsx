export default function ConfidentialitePage() {
  return (
    <div className="container">
      <h1>Confidentialité</h1>
      <article className="page-legale">
        <p>
          Dernière mise à jour : 22 décembre 2026.
        </p>

        <section>
          <h2>Responsable du traitement</h2>
          <p>
            Ko Liggey, association sise à Samia, El Mina, Nouakchott – Mauritanie, traite les données nécessaires au
            fonctionnement du site et au suivi des demandes reçues.
          </p>
          <p>
            Pour toute question ou demande concernant vos données personnelles :{' '}
            <a href="mailto:koliggey@gmail.com">koliggey@gmail.com</a>.
          </p>
        </section>

        <section>
          <h2>Données collectées</h2>
          <p>Selon le formulaire utilisé, nous pouvons collecter :</p>
          <ul>
            <li>nom et prénoms ;</li>
            <li>adresse courriel ;</li>
            <li>message ou motif de la demande ;</li>
            <li>réponses aux champs de formulaire proposés pour une formation ;</li>
            <li>statut de la demande et historique nécessaire à son traitement.</li>
          </ul>
          <p>
            Les visiteurs ne créent pas de compte public. Les identifiants du bureau sont gérés séparément par
            l’administrateur du projet Supabase.
          </p>
        </section>

        <section>
          <h2>Finalités et traitement</h2>
          <p>Vos données sont utilisées uniquement pour :</p>
          <ul>
            <li>répondre à une demande d’adhésion ;</li>
            <li>enregistrer et suivre une demande d’inscription à une formation ;</li>
            <li>vérifier une demande reçue via une invitation personnelle ;</li>
            <li>permettre aux membres autorisés du bureau de gérer les demandes ;</li>
            <li>protéger les formulaires contre les automatismes abusifs.</li>
          </ul>
          <p>
            Les demandes publiques ne sont pas directement visibles dans les comptes visiteurs ni publiées sur les
            pages du site.
          </p>
        </section>

        <section>
          <h2>Protection contre les automatismes</h2>
          <p>
            Les formulaires peuvent utiliser Cloudflare Turnstile. Cloudflare reçoit les informations nécessaires au
            contrôle anti-robots, notamment une preuve de vérification et les données techniques nécessaires à ce
            service. La clé secrète reste uniquement côté serveur.
          </p>
        </section>

        <section>
          <h2>Cookies et sessions</h2>
          <p>
            Le site utilise des cookies techniques indispensables au fonctionnement des espaces protégés et des
            invitations :
          </p>
          <ul>
            <li>cookies de session pour l’authentification du bureau ;</li>
            <li>cookie temporaire portant le jeton d’une invitation d’adhésion, limité au chemin d’adhésion.</li>
          </ul>
          <p>
            Ces cookies ne servent pas à suivre vos déplacements à des fins publicitaires. Ils sont gérés par le
            navigateur et le serveur selon les règles de sécurité du site.
          </p>
        </section>

        <section>
          <h2>Destinataires</h2>
          <p>
            Les données sont accessibles aux membres autorisés du bureau, à l’administrateur technique du projet et aux
            prestataires nécessaires à l’hébergement du site et au fonctionnement de la base de données.
          </p>
          <p>
            Elles ne sont pas vendues. Elles ne sont pas utilisées à des fins publicitaires.
          </p>
        </section>

        <section>
          <h2>Durée de conservation</h2>
          <dl>
            <dt>Demandes acceptées ou en cours de traitement</dt>
            <dd>Elles sont conservées jusqu’à 12 mois après leur traitement, sauf nécessité administrative ou juridique particulière.</dd>
            <dt>Demandes refusées</dt>
            <dd>Les données sont conservées pendant 3 mois après le refus, puis supprimées.</dd>
            <dt>Invitations d’adhésion</dt>
            <dd>Une invitation expire après 14 jours et reste limitée à un usage unique.</dd>
            <dt>Cookies techniques</dt>
            <dd>Ils sont conservés pour la durée nécessaire à la session ou à l’invitation en cours.</dd>
          </dl>
        </section>

        <section>
          <h2>Sécurité</h2>
          <p>
            Le site utilise le chiffrement HTTPS en production, une authentification réservée au bureau, des droits
            PostgreSQL, des règles de sécurité au niveau des lignes et des traitements serveur pour les données
            sensibles. Les personnes autorisées doivent également protéger leurs identifiants.
          </p>
        </section>

        <section>
          <h2>Vos droits</h2>
          <p>
            Vous pouvez demander l’accès, la rectification ou la suppression de vos données, ainsi que poser une
            question sur leur utilisation, en écrivant à{' '}
            <a href="mailto:koliggey@gmail.com">koliggey@gmail.com</a>.
          </p>
          <p>
            Pour vérifier votre demande, nous pouvons vous demander une information permettant de confirmer votre
            identité. Les demandes seront traitées dans les meilleurs délais.
          </p>
        </section>

        <section>
          <h2>Modification de cette politique</h2>
          <p>
            Cette politique peut être mise à jour pour tenir compte des évolutions du site, des services techniques ou
            des obligations applicables. La date de dernière mise à jour est indiquée en haut de cette page.
          </p>
        </section>
      </article>
    </div>
  );
}
