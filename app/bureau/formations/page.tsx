import Link from 'next/link';
import { ChampLienYoutube } from '@/components/bureau/ChampLienYoutube';
import { Notice } from '@/components/bureau/Notice';
import { createFormation } from '@/app/bureau/formations/actions';
import { boardSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function BureauFormationsPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const { message } = await searchParams;
  const { supabase } = await boardSession();
  const { data } = await supabase.from('formations').select('id, slug, titre, publiee, archivee').order('created_at', {
    ascending: false,
  });
  const formations = (data ?? []) as { id: string; titre: string; publiee: boolean; archivee: boolean }[];

  return (
    <>
      <h1>Formations</h1>
      <Notice message={message} />

      <h2>Nouvelle formation</h2>
      <form action={createFormation} className="form">
        <div className="field">
          <label htmlFor="titre">Titre (obligatoire)</label>
          <input id="titre" name="titre" type="text" required maxLength={200} />
        </div>
        <ChampLienYoutube />
        <button type="submit" className="button">
          Créer la formation
        </button>
      </form>
      <p>La formation est créée en brouillon : elle reste invisible au public jusqu’à sa publication.</p>

      <h2>Toutes les formations</h2>
      {formations.length === 0 ? (
        <div className="empty-state">Aucune formation.</div>
      ) : (
        <ul className="liste">
          {formations.map((formation) => (
            <li key={formation.id}>
              <Link href={`/bureau/formations/${formation.id}`}>{formation.titre}</Link>{' '}
              <span>
                ({formation.archivee ? 'archivée' : formation.publiee ? 'publiée' : 'brouillon'})
              </span>{' '}
              <Link href={`/bureau/formations/${formation.id}/demandes`}>Demandes</Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
