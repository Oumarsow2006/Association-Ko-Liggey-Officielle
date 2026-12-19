import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import { BoutonConfirme } from '@/components/bureau/BoutonConfirme';
import { Notice } from '@/components/bureau/Notice';
import { boardSession } from '@/lib/auth';
import { mettreEnAttente, refuserDemande, retenirDemande } from '@/app/bureau/formations/[id]/demandes/actions';

export const dynamic = 'force-dynamic';

interface FormationRow {
  id: string;
  titre: string;
  capacite: number | null;
}

interface ChampRow {
  id: string;
  libelle: string;
}

interface DemandeRow {
  id: string;
  nom: string;
  courriel: string;
  reponses: Record<string, unknown>;
  statut: string;
  formulaire_version: number;
}

const LIBELLE_VERSION_ANCIENNE = 'Champ d’une version précédente du formulaire';

function texteReponse(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  // Cases à cocher : une liste de textes, affichée dans l’ordre des options.
  if (Array.isArray(value)) {
    const cochees = value.filter((v): v is string => typeof v === 'string' && v !== '');
    return cochees.length > 0 ? cochees.join(', ') : 'Sans réponse';
  }
  if (typeof value === 'string' && value !== '') return value;
  return 'Sans réponse';
}

/** Le prénom est une réponse rangée sous la clé « prenom » ; les anciennes demandes n’en ont pas. */
function prenomDe(d: DemandeRow): string {
  return typeof d.reponses.prenom === 'string' ? d.reponses.prenom : '';
}

export default async function BureauDemandesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const { id } = await params;
  const { message } = await searchParams;
  const { supabase } = await boardSession();

  const { data: formationData } = await supabase
    .from('formations')
    .select('id, titre, capacite')
    .eq('id', id)
    .maybeSingle();
  if (!formationData) notFound();
  const formation = formationData as FormationRow;

  const { data: champsData } = await supabase.from('champs_formulaire').select('id, libelle').eq('formation_id', id);
  const libelles = new Map(((champsData ?? []) as ChampRow[]).map((c) => [c.id, c.libelle]));

  const { data: demandesData, error } = await supabase
    .from('demandes_formation')
    .select('id, nom, courriel, reponses, statut, formulaire_version')
    .eq('formation_id', id)
    .order('created_at', { ascending: true });
  const demandes = (demandesData ?? []) as DemandeRow[];
  const retenues = demandes.filter((d) => d.statut === 'retenue');
  const enAttente = demandes.filter((d) => d.statut === 'liste_attente');
  const recues = demandes.filter((d) => d.statut === 'reçue');

  const places =
    formation.capacite === null
      ? `${retenues.length} retenue(s), places illimitées`
      : `${retenues.length} retenue(s) sur ${formation.capacite} place(s)`;

  const carte = (d: DemandeRow) => (
    <li key={d.id}>
      <h3>{prenomDe(d) ? `${prenomDe(d)} ${d.nom}` : d.nom}</h3>
      <p>
        <a href={`mailto:${d.courriel}`}>{d.courriel}</a> · formulaire version {d.formulaire_version}
      </p>
      <dl className="details">
        {Object.entries(d.reponses)
          .filter(([cle]) => cle !== 'prenom')
          .map(([cle, valeur]) => (
            <Fragment key={cle}>
              <dt>{libelles.get(cle) ?? LIBELLE_VERSION_ANCIENNE}</dt>
              <dd>{texteReponse(valeur)}</dd>
            </Fragment>
          ))}
      </dl>
      <div className="actions">
        {d.statut !== 'retenue' ? (
          <form action={retenirDemande}>
            <input type="hidden" name="formationId" value={id} />
            <input type="hidden" name="id" value={d.id} />
            <button type="submit" className="button">
              Retenir
            </button>
          </form>
        ) : null}
        {d.statut !== 'liste_attente' ? (
          <form action={mettreEnAttente}>
            <input type="hidden" name="formationId" value={id} />
            <input type="hidden" name="id" value={d.id} />
            <button type="submit" className="button-secondary">
              Mettre en liste d’attente
            </button>
          </form>
        ) : null}
        <form action={refuserDemande}>
          <input type="hidden" name="formationId" value={id} />
          <input type="hidden" name="id" value={d.id} />
          <BoutonConfirme message="Refuser cette demande ? Les données de la personne seront supprimées définitivement." className="button-secondary">
            Refuser et supprimer
          </BoutonConfirme>
        </form>
      </div>
    </li>
  );

  const groupe = (titre: string, liste: DemandeRow[]) =>
    liste.length === 0 ? null : (
      <section>
        <h2>
          {titre} ({liste.length})
        </h2>
        <ul className="liste">{liste.map(carte)}</ul>
      </section>
    );

  return (
    <>
      <p>
        <Link href={`/bureau/formations/${id}`}>Retour à la formation</Link>
      </p>
      <h1>Demandes : {formation.titre}</h1>
      <p>{places}</p>
      <Notice message={message} />
      {error ? (
        <p role="alert" className="form-alert">
          Les demandes ne peuvent pas être chargées. Réessayez.
        </p>
      ) : null}
      {!error && demandes.length === 0 ? (
        <div className="empty-state">
          <p>Aucune demande pour le moment.</p>
        </div>
      ) : null}
      {groupe('Retenues', retenues)}
      {groupe('Liste d’attente', enAttente)}
      {groupe('À examiner', recues)}
    </>
  );
}
