import Link from 'next/link';
import { isPastDeadline, jourMoisAnnee } from '@/lib/calendrier';
import { formatPrix, type Formation } from '@/lib/content';

/**
 * Date d’une formation, en tête de sa ligne : jour, mois et année. Sans date de début, on le dit, sans inventer de date.
 */
export function DateAgenda({ dateDebut }: { dateDebut: string | null }) {
  if (dateDebut === null) {
    return <p className="agenda__date agenda__date--a-preciser">Date à confirmer</p>;
  }
  // Midi UTC : une date du calendrier ne change de jour selon aucun fuseau.
  const { jour, mois, annee } = jourMoisAnnee(new Date(`${dateDebut}T12:00:00Z`), 'UTC');
  return (
    <time className="agenda__date" dateTime={dateDebut}>
      <span className="agenda__jour">{jour}</span>
      <span className="agenda__mois">{mois}</span>
      <span className="agenda__annee">{annee}</span>
    </time>
  );
}

/**
 * Agenda des formations : une ligne par formation. La date en tête, le titre avec ses faits pratiques (dates, lieu,
 * tarif, places), puis l’inscription, dans sa propre colonne. `compact` (accueil) garde le titre, les dates, le lieu,
 * le tarif et l’inscription, sans la liste des faits.
 */
export function AgendaFormations({
  formations,
  today,
  niveauTitre,
  compact = false,
}: {
  formations: Formation[];
  today: string;
  niveauTitre: 'h2' | 'h3';
  compact?: boolean;
}) {
  const Titre = niveauTitre;
  return (
    <ul className={compact ? 'agenda agenda--compact' : 'agenda'}>
      {formations.map((formation) => {
        const lienFiche = `/formations/${formation.slug}`;
        const fermee = isPastDeadline(formation.date_limite, today);
        return (
          <li key={formation.id} className="agenda__ligne">
            <DateAgenda dateDebut={formation.date_debut} />
            <div className="agenda__corps">
              <Titre className="agenda__titre">
                <Link href={lienFiche}>{formation.titre}</Link>
              </Titre>
              {compact ? (
                <p className="agenda__resume">
                  {[formation.dates_texte, formation.lieu || 'Lieu à confirmer', formatPrix(formation)]
                    .filter((valeur) => valeur !== '')
                    .join(' · ')}
                </p>
              ) : (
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
                  <dt>Places</dt>
                  <dd>{formation.capacite === null ? 'Places illimitées' : 'Limitées'}</dd>
                </dl>
              )}
            </div>
            <p className="agenda__action">
              {fermee ? (
                <span className="agenda__ferme">Inscriptions closes</span>
              ) : (
                <Link className="button" href={lienFiche}>
                  Voir et s’inscrire
                </Link>
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
