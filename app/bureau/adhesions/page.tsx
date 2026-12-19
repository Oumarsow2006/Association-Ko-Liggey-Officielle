import { BoutonConfirme } from '@/components/bureau/BoutonConfirme';
import { InviteForm } from '@/components/bureau/InviteForm';
import { Notice } from '@/components/bureau/Notice';
import { accepterAdhesion, refuserAdhesion } from '@/app/bureau/adhesions/actions';
import { boardSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface DemandeAdhesion {
  id: string;
  nom: string;
  courriel: string;
  message: string;
  statut: string;
  origine: string;
}

const ORIGINE: Record<string, string> = {
  spontanée: 'Demande spontanée',
  invitation: 'Sur invitation',
};

export default async function BureauAdhesionsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const { supabase } = await boardSession();

  const { data, error } = await supabase
    .from('demandes_adhesion')
    .select('id, nom, courriel, message, statut, origine')
    .order('created_at', { ascending: true });
  const demandes = (data ?? []) as DemandeAdhesion[];
  const aExaminer = demandes.filter((d) => d.statut === 'reçue');
  const acceptees = demandes.filter((d) => d.statut === 'acceptée');

  return (
    <>
      <h1>Adhésions</h1>
      <Notice message={message} />
      <InviteForm />

      <section>
        <h2>Demandes à examiner</h2>
        {error ? (
          <p role="alert" className="form-alert">
            Les demandes ne peuvent pas être chargées. Réessayez.
          </p>
        ) : null}
        {!error && aExaminer.length === 0 ? (
          <div className="empty-state">
            <p>Aucune demande à examiner.</p>
          </div>
        ) : null}
        <ul className="liste">
          {aExaminer.map((d) => (
            <li key={d.id}>
              <h3>{d.nom}</h3>
              <p>
                <a href={`mailto:${d.courriel}`}>{d.courriel}</a> · {ORIGINE[d.origine] ?? d.origine}
              </p>
              {d.message ? <p className="texte">{d.message}</p> : null}
              <div className="actions">
                <form action={accepterAdhesion}>
                  <input type="hidden" name="id" value={d.id} />
                  <button type="submit" className="button">
                    Accepter
                  </button>
                </form>
                <form action={refuserAdhesion}>
                  <input type="hidden" name="id" value={d.id} />
                  <BoutonConfirme message="Refuser cette demande ? Les données de la personne seront supprimées définitivement." className="button-secondary">
                    Refuser et supprimer
                  </BoutonConfirme>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {acceptees.length > 0 ? (
        <section>
          <h2>Demandes acceptées ({acceptees.length})</h2>
          <ul className="liste">
            {acceptees.map((d) => (
              <li key={d.id}>
                {d.nom} · <a href={`mailto:${d.courriel}`}>{d.courriel}</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
