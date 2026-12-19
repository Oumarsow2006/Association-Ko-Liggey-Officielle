import Image from 'next/image';
import { ChoixPhotoAccueil } from '@/components/bureau/ChoixPhotoAccueil';
import { Notice } from '@/components/bureau/Notice';
import { boardSession } from '@/lib/auth';
import { enregistrerPhotoAccueil } from '@/app/bureau/personnalisation/actions';
import { BUCKET_PHOTOS, DUREE_URL_PHOTO, TEXTE_ALTERNATIF_MAX } from '@/lib/photos';

export const dynamic = 'force-dynamic';

export default async function BureauPersonnalisationPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const { supabase } = await boardSession();
  const { data, error } = await supabase
    .from('accueil_photo')
    .select('chemin, texte_alternatif')
    .eq('id', 1)
    .maybeSingle();
  const actuelle = data as { chemin: string; texte_alternatif: string } | null;
  const { data: signee } = actuelle
    ? await supabase.storage.from(BUCKET_PHOTOS).createSignedUrl(actuelle.chemin, DUREE_URL_PHOTO)
    : { data: null };

  return (
    <>
      <h1>Personnalisation du site</h1>
      <p>
        Ici, le bureau modifie ce que voient les visiteurs. La photo d’accueil est celle du grand bandeau de la page
        d’accueil, à côté du slogan. Tant que vous n’avez pas enregistré, le site public ne change pas.
      </p>
      <Notice message={message} />

      <section aria-labelledby="photo-accueil">
        <h2 id="photo-accueil">Photo d’accueil</h2>
        {error ? (
          <p>Impossible de lire la photo enregistrée. Vérifiez que la migration 0014 est appliquée.</p>
        ) : !actuelle ? (
          <p>Aucune photo n’est enregistrée : la photo d’origine de l’association est affichée sur l’accueil.</p>
        ) : !signee ? (
          <p>Impossible d’afficher la photo enregistrée pour l’instant.</p>
        ) : (
          <figure className="photo-accueil-actuelle">
            <div className="apercu apercu--accueil">
              <Image src={signee.signedUrl} alt="" fill unoptimized sizes="(max-width: 40rem) 100vw, 26rem" />
            </div>
            <figcaption>
              Photo affichée sur l’accueil. Texte alternatif enregistré : {actuelle.texte_alternatif}
            </figcaption>
          </figure>
        )}

        <form action={enregistrerPhotoAccueil} className="form">
          <ChoixPhotoAccueil />
          <div className="field">
            <label htmlFor="texte_alternatif">Texte alternatif de la photo (obligatoire)</label>
            <input
              id="texte_alternatif"
              name="texte_alternatif"
              type="text"
              required
              maxLength={TEXTE_ALTERNATIF_MAX}
              aria-describedby="aide-texte-alternatif"
            />
            <p id="aide-texte-alternatif">
              Décrivez la photo pour les personnes qui ne la voient pas, en {TEXTE_ALTERNATIF_MAX} caractères au plus.
            </p>
          </div>
          <div className="actions">
            <button type="submit">Enregistrer la photo d’accueil</button>
          </div>
        </form>
      </section>
    </>
  );
}
