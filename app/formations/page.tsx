import { AgendaFormations } from '@/components/AgendaFormations';
import { EtatVide, MESSAGE_INDISPONIBLE } from '@/components/EtatVide';
import { comparerAgenda, todayOnSite } from '@/lib/calendrier';
import { getPublishedFormations } from '@/lib/content';

export const dynamic = 'force-dynamic';

export default async function FormationsPage() {
  const formations = await getPublishedFormations();
  const aujourdhui = todayOnSite();
  return (
    <>
      <div className="container container--titre">
        <h1>Formations</h1>
      </div>
      <section className="bande-sable" aria-label="Agenda des formations">
        <div className="container">
          {!formations.ok ? (
            <EtatVide>{MESSAGE_INDISPONIBLE}</EtatVide>
          ) : formations.data.length === 0 ? (
            <EtatVide>Aucune formation pour le moment.</EtatVide>
          ) : (
            <AgendaFormations
              formations={[...formations.data].sort((a, b) => comparerAgenda(a, b, aujourdhui))}
              today={aujourdhui}
              niveauTitre="h2"
            />
          )}
        </div>
      </section>
    </>
  );
}
