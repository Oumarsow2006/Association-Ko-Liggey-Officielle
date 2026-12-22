export default function MentionsLegalesPage() {
  return (
    <div className="container">
      <h1>Mentions légales</h1>
      <article className="page-legale">
        <section>
          <h2>Éditeur du site</h2>
          <dl>
            <dt>Association</dt>
            <dd>Ko Liggey</dd>
            <dt>Siège social</dt>
            <dd>Samia, El Mina, Nouakchott – Mauritanie</dd>
            <dt>Courriel</dt>
            <dd><a href="mailto:koliggey@gmail.com">koliggey@gmail.com</a></dd>
            <dt>Téléphone</dt>
            <dd><a href="tel:+22248551061">+222 48 55 10 61</a></dd>
            <dt>Responsable de la publication</dt>
            <dd>Un membre du bureau de Ko Liggey</dd>
          </dl>
          <p>
            Le statut juridique détaillé de l’association doit être inscrit ici dès validation officielle de son document
            fondateur. Cette mention ne remplace pas l’information juridique figurant sur les documents officiels.
          </p>
        </section>

        <section>
          <h2>Direction de la publication</h2>
          <p>
            La publication de ce site est assurée par un membre du bureau de Ko Liggey, responsable de la publication
            désigné pour ses contenus.
          </p>
        </section>

        <section>
          <h2>Hébergement et infrastructure</h2>
          <p>
            Le site est hébergé par Vercel. Les données applicatives sont hébergées auprès de Supabase et les
            vérifications anti-robots auprès de Cloudflare Turnstile. Les régions réelles de stockage doivent être
            vérifiées dans les tableaux de bord des services concernés.
          </p>
        </section>

        <section>
          <h2>Propriété intellectuelle</h2>
          <p>
            Les textes, éléments graphiques, photographies et autres contenus du site, sauf mention contraire,
            appartiennent à Ko Liggey ou sont utilisés avec l’autorisation de leurs titulaires. Toute reproduction,
            diffusion ou exploitation non autorisée est interdite.
          </p>
          <p>
            Le nom « Ko Liggey », le logo et la devise « Mon travail, ma dignité » appartiennent à l’association.
          </p>
        </section>

        <section>
          <h2>Responsabilité</h2>
          <p>
            Ko Liggey s’efforce de maintenir les informations exactes et à jour. Des erreurs, délais de mise à jour ou
            interruptions temporaires peuvent toutefois intervenir. L’association ne saurait être tenue responsable
            d’un dommage résultant de l’utilisation du site ou de la consultation d’informations incomplètes.
          </p>
          <p>
            Les liens vers des sites ou réseaux sociaux tiers sont fournis pour information. Ko Liggey n’est pas
            responsable du contenu ou du fonctionnement de ces services externes.
          </p>
        </section>

        <section>
          <h2>Données personnelles</h2>
          <p>
            Les demandes d’inscription et d’adhésion sont traitées conformément à la <a href="/confidentialite">politique de confidentialité</a>.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p>
            Pour toute question concernant le site : <a href="mailto:koliggey@gmail.com">koliggey@gmail.com</a>.
          </p>
        </section>
      </article>
    </div>
  );
}
