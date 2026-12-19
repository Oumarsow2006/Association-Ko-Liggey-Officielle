import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BoutonConfirme } from '@/components/bureau/BoutonConfirme';
import { ChampCategorie } from '@/components/bureau/ChampCategorie';
import { ChampLienVideo } from '@/components/bureau/ChampLienVideo';
import { ChoixPhotos } from '@/components/bureau/ChoixPhotos';
import { Notice } from '@/components/bureau/Notice';
import { libelleCategorie, type Categorie } from '@/lib/actualites';
import { boardSession } from '@/lib/auth';
import { BUCKET_PHOTOS, DUREE_URL_PHOTO, LEGENDE_MAX, MAX_PHOTOS_PAR_PUBLICATION, TEXTE_ALTERNATIF_MAX } from '@/lib/photos';
import {
  ajouterPhotos,
  modifierAnnonce,
  modifierDescriptionPhoto,
  supprimerPhoto,
} from '@/app/bureau/annonces/actions';

export const dynamic = 'force-dynamic';

interface AnnonceDetail {
  id: string;
  titre: string;
  texte: string;
  publiee: boolean;
  categorie: Categorie;
  categorie_precision: string | null;
  date_actualite: string;
  lien_video: string | null;
}

interface PhotoRow {
  id: string;
  chemin: string;
  texte_alternatif: string | null;
  legende: string | null;
}

export default async function BureauAnnonceModifierPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const { id } = await params;
  const { message } = await searchParams;
  const { supabase } = await boardSession();

  const { data: annonceData } = await supabase
    .from('annonces')
    .select('id, titre, texte, publiee, categorie, categorie_precision, date_actualite, lien_video')
    .eq('id', id)
    .maybeSingle();
  if (!annonceData) notFound();
  const annonce = annonceData as AnnonceDetail;

  const { data: photosData } = await supabase
    .from('annonce_photos')
    .select('id, chemin, texte_alternatif, legende')
    .eq('annonce_id', id)
    .order('created_at', { ascending: true });
  const photos = (photosData ?? []) as PhotoRow[];

  // Aperçus : URLs signées de courte durée, créées par la session du bureau (la règle de stockage le permet).
  const { data: signees } =
    photos.length > 0
      ? await supabase.storage.from(BUCKET_PHOTOS).createSignedUrls(
          photos.map((photo) => photo.chemin),
          DUREE_URL_PHOTO,
        )
      : { data: null };
  const urlParChemin = new Map(
    (signees ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );

  const enregistrer = modifierAnnonce.bind(null, id);
  const ajouter = ajouterPhotos.bind(null, id);
  const limite = MAX_PHOTOS_PAR_PUBLICATION - photos.length;

  return (
    <>
      <p>
        <Link href="/bureau/annonces">Retour à la liste des actualités et réalisations</Link>
      </p>
      <h1>{annonce.titre}</h1>
      <p>{libelleCategorie(annonce.categorie, annonce.categorie_precision)}</p>
      <Notice message={message} />

      <form action={enregistrer} className="form">
        <h2>Informations</h2>
        <div className="field">
          <label htmlFor="titre">Titre (obligatoire)</label>
          <input id="titre" name="titre" type="text" required maxLength={200} defaultValue={annonce.titre} />
        </div>
        <ChampCategorie categorieInitiale={annonce.categorie} precisionInitiale={annonce.categorie_precision} />
        <div className="field">
          <label htmlFor="date_actualite">Date de l’actualité (obligatoire)</label>
          <input id="date_actualite" name="date_actualite" type="date" required defaultValue={annonce.date_actualite} />
        </div>
        <div className="field">
          <label htmlFor="texte">Texte</label>
          <textarea id="texte" name="texte" rows={6} maxLength={2000} defaultValue={annonce.texte} />
        </div>
        <ChampLienVideo defaut={annonce.lien_video} />
        <div className="field">
          <label className="checkbox">
            <input type="checkbox" name="publiee" defaultChecked={annonce.publiee} />
            <span>Publiée (visible du public)</span>
          </label>
        </div>
        <button type="submit" className="button">
          Enregistrer la publication
        </button>
      </form>

      <section aria-labelledby="photos">
        <h2 id="photos">
          Photos ({photos.length} sur {MAX_PHOTOS_PAR_PUBLICATION})
        </h2>
        <p>
          Les photos n’apparaissent sur le site que si la publication est publiée. La première photo sert de couverture ;
          le texte alternatif et la légende sont facultatifs.
        </p>

        {photos.length === 0 ? (
          <div className="empty-state">
            <p>Aucune photo pour le moment.</p>
          </div>
        ) : (
          <ul className="photos-liste">
            {photos.map((photo, index) => {
              const url = urlParChemin.get(photo.chemin);
              return (
                <li key={photo.id} className="photo-carte">
                  {url ? (
                    <div className="apercu">
                      <Image src={url} alt={photo.texte_alternatif ?? ''} fill unoptimized sizes="22rem" />
                    </div>
                  ) : (
                    <p>Aperçu indisponible pour cette photo.</p>
                  )}
                  <form action={modifierDescriptionPhoto}>
                    <input type="hidden" name="annonceId" value={id} />
                    <input type="hidden" name="id" value={photo.id} />
                    <div className="field">
                      <label htmlFor={`alt-${photo.id}`}>Texte alternatif de la photo {index + 1} (facultatif)</label>
                      <input
                        id={`alt-${photo.id}`}
                        name="texte_alternatif"
                        type="text"
                        maxLength={TEXTE_ALTERNATIF_MAX}
                        defaultValue={photo.texte_alternatif ?? ''}
                      />
                      <label htmlFor={`legende-${photo.id}`}>Légende sous la photo (facultative)</label>
                      <input
                        id={`legende-${photo.id}`}
                        name="legende"
                        type="text"
                        maxLength={LEGENDE_MAX}
                        defaultValue={photo.legende ?? ''}
                      />
                    </div>
                    <div className="actions">
                      <button type="submit" className="button-secondary">
                        Enregistrer la description
                      </button>
                    </div>
                  </form>
                  <form action={supprimerPhoto} className="actions">
                    <input type="hidden" name="annonceId" value={id} />
                    <input type="hidden" name="id" value={photo.id} />
                    <BoutonConfirme message="Retirer cette photo de la publication ?" className="button-secondary">
                      Retirer cette photo
                    </BoutonConfirme>
                  </form>
                </li>
              );
            })}
          </ul>
        )}

        {limite > 0 ? (
          <form action={ajouter} className="form">
            <h3>Ajouter des photos</h3>
            <ChoixPhotos maximum={limite} />
            <button type="submit" className="button">
              Ajouter ces photos
            </button>
          </form>
        ) : (
          <p>Cette publication a atteint la limite de huit photos. Retirez-en une pour en ajouter.</p>
        )}
      </section>
    </>
  );
}
