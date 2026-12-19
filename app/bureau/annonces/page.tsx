import Link from 'next/link';
import { BoutonConfirme } from '@/components/bureau/BoutonConfirme';
import { ChampCategorie } from '@/components/bureau/ChampCategorie';
import { ChampLienVideo } from '@/components/bureau/ChampLienVideo';
import { Notice } from '@/components/bureau/Notice';
import { formaterDateActualite, libelleCategorie, type Categorie } from '@/lib/actualites';
import { boardSession } from '@/lib/auth';
import { todayOnSite } from '@/lib/calendrier';
import { createAnnonce, setPublication, supprimerAnnonce } from '@/app/bureau/annonces/actions';

export const dynamic = 'force-dynamic';

interface AnnonceRow {
  id: string;
  titre: string;
  publiee: boolean;
  categorie: Categorie;
  categorie_precision: string | null;
  date_actualite: string;
  annonce_photos: { id: string }[] | null;
}

export default async function BureauAnnoncesPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const { message } = await searchParams;
  const { supabase } = await boardSession();
  const { data } = await supabase
    .from('annonces')
    .select('id, titre, publiee, categorie, categorie_precision, date_actualite, annonce_photos(id)')
    .order('created_at', { ascending: false });
  const annonces = (data ?? []) as AnnonceRow[];

  return (
    <>
      <h1>Actualités et réalisations</h1>
      <p>
        Annonces, activités réalisées, formations terminées et autres réalisations. Une publication n’apparaît sur le site
        que si elle est publiée.
      </p>
      <Notice message={message} />

      <h2>Nouvelle publication</h2>
      <form action={createAnnonce} className="form">
        <div className="field">
          <label htmlFor="titre">Titre (obligatoire)</label>
          <input id="titre" name="titre" type="text" required maxLength={200} />
        </div>
        <ChampCategorie categorieInitiale="annonce" precisionInitiale={null} />
        <div className="field">
          <label htmlFor="date_actualite">Date de l’actualité (obligatoire)</label>
          <input id="date_actualite" name="date_actualite" type="date" required defaultValue={todayOnSite()} />
        </div>
        <div className="field">
          <label htmlFor="texte">Texte</label>
          <textarea id="texte" name="texte" rows={6} maxLength={2000} />
        </div>
        <ChampLienVideo />
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" name="publiee" />
            <span>Publier tout de suite</span>
          </label>
        </div>
        <button type="submit" className="button">
          Enregistrer la publication
        </button>
      </form>
      <p>Les photos s’ajoutent après l’enregistrement, sur la page de modification de la publication.</p>

      <h2>Toutes les publications</h2>
      {annonces.length === 0 ? (
        <div className="empty-state">Aucune publication.</div>
      ) : (
        <ul className="liste">
          {annonces.map((annonce) => {
            const nPhotos = (annonce.annonce_photos ?? []).length;
            return (
              <li key={annonce.id}>
                <strong>{annonce.titre}</strong>{' '}
                <span>
                  ({libelleCategorie(annonce.categorie, annonce.categorie_precision)} · {formaterDateActualite(annonce.date_actualite)} ·{' '}
                  {annonce.publiee ? 'publiée' : 'brouillon'} · {nPhotos}{' '}
                  {nPhotos > 1 ? 'photos' : 'photo'})
                </span>
                <div className="actions">
                  <Link href={`/bureau/annonces/${annonce.id}`} className="button-secondary">
                    Modifier
                  </Link>
                  <form action={setPublication}>
                    <input type="hidden" name="id" value={annonce.id} />
                    <input type="hidden" name="publiee" value={annonce.publiee ? 'false' : 'true'} />
                    <button type="submit" className="button-secondary">
                      {annonce.publiee ? 'Dépublier' : 'Publier'}
                    </button>
                  </form>
                  <form action={supprimerAnnonce}>
                    <input type="hidden" name="id" value={annonce.id} />
                    <BoutonConfirme
                      message="Supprimer cette publication et ses photos ? Cette action est définitive."
                      className="button-secondary"
                    >
                      Supprimer
                    </BoutonConfirme>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
