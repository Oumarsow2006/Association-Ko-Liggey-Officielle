import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BoutonConfirme } from '@/components/bureau/BoutonConfirme';
import { ChampLienYoutube } from '@/components/bureau/ChampLienYoutube';
import { EditeurChamps } from '@/components/bureau/EditeurChamps';
import { Notice } from '@/components/bureau/Notice';
import { schemaChampsEvolue } from '@/lib/bureau';
import { boardSession } from '@/lib/auth';
import { configurationChamps, type ChampRowDb } from '@/lib/champs';
import { saveFormation, supprimerFormation } from '@/app/bureau/formations/[id]/actions';

export const dynamic = 'force-dynamic';

interface FormationRow {
  id: string;
  titre: string;
  description: string;
  dates_texte: string;
  lieu: string;
  date_debut: string | null;
  date_limite: string | null;
  gratuite: boolean;
  prix_texte: string | null;
  capacite: number | null;
  publiee: boolean;
  archivee: boolean;
  formulaire_version: number;
  lien_youtube: string | null;
}

export default async function BureauFormationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const { id } = await params;
  const { message } = await searchParams;
  const { supabase } = await boardSession();

  const { data: formationData } = await supabase.from('formations').select('*').eq('id', id).maybeSingle();
  if (!formationData) notFound();
  const formation = formationData as FormationRow;

  // Décompte affiché avant la suppression. Si une lecture échoue, la suppression n'est pas proposée.
  const [demandesResult, champsCountResult] = await Promise.all([
    supabase.from('demandes_formation').select('id', { count: 'exact', head: true }).eq('formation_id', id),
    supabase.from('champs_formulaire').select('id', { count: 'exact', head: true }).eq('formation_id', id),
  ]);
  const nDemandes = demandesResult.count;
  const nChamps = champsCountResult.count;

  // Toutes les colonnes, archivés compris : la liste affichée est la configuration active.
  const { data: champsData, error: champsError } = await supabase
    .from('champs_formulaire')
    .select('*')
    .eq('formation_id', id)
    .order('ordre', { ascending: true });
  const configuration = configurationChamps((champsData ?? []) as ChampRowDb[]);
  const schema = await schemaChampsEvolue(supabase);
  const save = saveFormation.bind(null, id);
  const supprimer = supprimerFormation.bind(null, id);
  const selon = (n: number, singulier: string, pluriels: string) => (n > 1 ? pluriels : singulier);

  return (
    <>
      <h1>{formation.titre}</h1>
      <p>
        <Link href={`/bureau/formations/${id}/demandes`}>Voir les demandes d’inscription</Link> · version du formulaire :{' '}
        {formation.formulaire_version}
      </p>
      <Notice message={message} />

      <form action={save} className="form">
        <h2>Informations</h2>
        <div className="field">
          <label htmlFor="titre">Titre (obligatoire)</label>
          <input id="titre" name="titre" type="text" required maxLength={200} defaultValue={formation.titre} />
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea id="description" name="description" rows={5} maxLength={2000} defaultValue={formation.description} />
        </div>
        <ChampLienYoutube defaut={formation.lien_youtube} />
        <div className="field">
          <label htmlFor="dates_texte">Dates (texte libre)</label>
          <input id="dates_texte" name="dates_texte" type="text" maxLength={200} defaultValue={formation.dates_texte} />
        </div>
        <div className="field">
          <label htmlFor="lieu">Lieu</label>
          <input id="lieu" name="lieu" type="text" maxLength={200} defaultValue={formation.lieu} />
        </div>
        <div className="field">
          <label htmlFor="date_debut">Date de début (pour « Formations à venir »)</label>
          <input id="date_debut" name="date_debut" type="date" defaultValue={formation.date_debut ?? ''} />
          <p>Sans date, la formation reste affichée comme à venir. Après cette date, elle n’apparaît plus sur l’accueil.</p>
        </div>
        <div className="field">
          <label htmlFor="date_limite">Date limite d’inscription</label>
          <input id="date_limite" name="date_limite" type="date" defaultValue={formation.date_limite ?? ''} />
        </div>
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" name="gratuite" defaultChecked={formation.gratuite} />
            <span>Formation gratuite</span>
          </label>
        </div>
        <div className="field">
          <label htmlFor="prix_texte">Tarif, si payante (texte libre)</label>
          <input id="prix_texte" name="prix_texte" type="text" maxLength={200} defaultValue={formation.prix_texte ?? ''} />
          <p>Le paiement en ligne n’est pas inclus dans cette version.</p>
        </div>
        <div className="field">
          <label htmlFor="capacite">Nombre de places (vide = illimité)</label>
          <input
            id="capacite"
            name="capacite"
            type="text"
            inputMode="numeric"
            defaultValue={formation.capacite === null ? '' : String(formation.capacite)}
          />
        </div>
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" name="publiee" defaultChecked={formation.publiee} />
            <span>Publiée (visible du public)</span>
          </label>
        </div>
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" name="archivee" defaultChecked={formation.archivee} />
            <span>Archivée (masquée du public ; l’archivage ne supprime rien)</span>
          </label>
        </div>

        <h2>Champs du formulaire d’inscription</h2>
        <p>
          Prénom, nom et courriel restent toujours dans le formulaire ; le nom et le courriel restent obligatoires. Retirer
          un champ l’archive : il n’est plus affiché, mais ses réponses restent lisibles dans les demandes. Toute
          modification de cette liste crée une nouvelle version du formulaire.
        </p>
        {schema === 'absent' ? (
          <p role="alert" className="form-alert">
            La migration 0010 de la base n’est pas encore appliquée : la liste des champs ne peut pas être enregistrée
            tant qu’elle ne l’est pas. Les champs ci-dessous sont ceux que le site affiche aujourd’hui.
          </p>
        ) : null}
        {schema === 'erreur' || champsError ? (
          <p role="alert" className="form-alert">
            La liste des champs ne peut pas être lue pour le moment. Elle n’est pas affichée, pour ne rien modifier par erreur.
          </p>
        ) : (
          <EditeurChamps initial={configuration} />
        )}

        <button type="submit" className="button">
          Enregistrer la formation
        </button>
      </form>

      {nDemandes !== null && nChamps !== null ? (
        <section aria-labelledby="suppression">
          <h2 id="suppression">Supprimer la formation</h2>
          <p>
            Cette suppression est définitive. Elle retire la formation et ses {nChamps}{' '}
            {selon(nChamps, 'champ', 'champs')} de formulaire.{' '}
            {nDemandes > 0
              ? `Elle retire aussi ses ${nDemandes} ${selon(nDemandes, 'demande', 'demandes')} d’inscription, avec les données personnelles qu’elles contiennent.`
              : 'Aucune demande d’inscription n’est liée à cette formation.'}
          </p>
          <p>Pour masquer la formation sans la supprimer, utilisez plutôt l’archivage ci-dessus.</p>
          <form action={supprimer} className="form">
            <input type="hidden" name="demandes" value={nDemandes} />
            <div className="field">
              <label className="checkbox">
                <input type="checkbox" name="confirmation" required />
                <span>
                  Je comprends que cette suppression est définitive
                  {nDemandes > 0
                    ? ` et supprime aussi ${nDemandes} ${selon(nDemandes, 'demande d’inscription', 'demandes d’inscription')}`
                    : ''}
                  .
                </span>
              </label>
            </div>
            <BoutonConfirme
              message={
                nDemandes > 0
                  ? `Supprimer définitivement cette formation et ses ${nDemandes} ${selon(nDemandes, 'demande', 'demandes')} d’inscription ?`
                  : 'Supprimer définitivement cette formation ?'
              }
              className="button-secondary"
            >
              Supprimer la formation
            </BoutonConfirme>
          </form>
        </section>
      ) : (
        <p role="alert" className="form-alert">
          Le décompte des demandes ne peut pas être lu : la suppression n’est pas proposée pour le moment.
        </p>
      )}
    </>
  );
}
