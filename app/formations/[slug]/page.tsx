import { notFound } from 'next/navigation';
import { DateAgenda } from '@/components/AgendaFormations';
import { EtatVide, MESSAGE_INDISPONIBLE } from '@/components/EtatVide';
import { RegistrationForm } from '@/components/forms/RegistrationForm';
import { formaterDateLongue, isPastDeadline, todayOnSite } from '@/lib/calendrier';
import { VideoFormation } from '@/components/formations/VideoFormation';
import { formatPrix, getFormation } from '@/lib/content';

export const dynamic = 'force-dynamic';

export default async function FormationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getFormation(slug);
  if (!result.ok) {
    return (
      <div className="container">
        <EtatVide>{MESSAGE_INDISPONIBLE}</EtatVide>
      </div>
    );
  }
  if (result.data === null) notFound();

  const { formation, champs } = result.data;
  const closed = isPastDeadline(formation.date_limite, todayOnSite());

  return (
    <article className="container">
      <h1>{formation.titre}</h1>
      <div className="fiche">
        <DateAgenda dateDebut={formation.date_debut} />
        <dl className="agenda__faits">
          {formation.dates_texte ? (
            <>
              <dt>Dates</dt>
              <dd>{formation.dates_texte}</dd>
            </>
          ) : null}
          <dt>Lieu</dt>
          <dd>{formation.lieu || 'Lieu à confirmer'}</dd>
          <dt>Tarif</dt>
          <dd>{formatPrix(formation)}</dd>
          {formation.date_limite ? (
            <>
              <dt>Date limite d’inscription</dt>
              <dd>{formaterDateLongue(new Date(`${formation.date_limite}T12:00:00Z`), 'UTC')}</dd>
            </>
          ) : null}
          <dt>Places</dt>
          <dd>
            {formation.capacite === null
              ? 'Places illimitées'
              : 'Places limitées : le bureau choisit les participants et peut mettre des demandes en liste d’attente.'}
          </dd>
        </dl>
      </div>
      {formation.description ? <p className="texte">{formation.description}</p> : null}
      <VideoFormation lien={formation.lien_youtube} titre={formation.titre} />

      <h2>Demande d’inscription</h2>
      {closed ? (
        <EtatVide>Les inscriptions à cette formation sont closes.</EtatVide>
      ) : (
        <>
          <p>Envoyez votre demande d’inscription. Le bureau l’examinera et vous informera de sa décision. Cette demande ne crée pas de compte.</p>
          <RegistrationForm formationSlug={formation.slug} champs={champs} />
        </>
      )}
    </article>
  );
}
