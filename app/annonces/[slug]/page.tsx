import Image from 'next/image';
import { notFound } from 'next/navigation';
import { EtatVide, MESSAGE_INDISPONIBLE } from '@/components/EtatVide';
import { formaterDateActualite, libelleCategorie, paragraphesTexte } from '@/lib/actualites';
import { getAnnonce, getPhotosAnnonce } from '@/lib/content';
import { libelleLienVideo, lienVideoAffichable } from '@/lib/lien-video';

export const dynamic = 'force-dynamic';

export default async function AnnoncePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getAnnonce(slug);
  if (!result.ok) {
    return (
      <div className="container">
        <EtatVide>{MESSAGE_INDISPONIBLE}</EtatVide>
      </div>
    );
  }
  if (result.data === null) notFound();

  const annonce = result.data;
  // Les photos sont un complément : si elles ne se chargent pas, le texte reste lisible.
  const photos = await getPhotosAnnonce(annonce.id);
  // La première photo est la couverture ; les suivantes forment la galerie.
  const [couverture, ...galerie] = photos.ok ? photos.data : [];
  const date = annonce.date_actualite;
  // Un lien absent ou qui ne respecte plus les règles n’affiche rien : ni bouton cassé, ni espace vide.
  const lienVideo = lienVideoAffichable(annonce.lien_video);

  return (
    <article className="container">
      <h1>{annonce.titre}</h1>
      <p className="actualite__meta">
        <span className="actualite__categorie">{libelleCategorie(annonce.categorie, annonce.categorie_precision)}</span>
        <time className="actualite__date" dateTime={date}>
          {formaterDateActualite(date)}
        </time>
      </p>
      {couverture ? (
        <figure className="couverture">
          <div className="apercu">
            <Image
              src={couverture.url}
              alt={couverture.texteAlternatif ?? ''}
              fill
              unoptimized
              sizes="(max-width: 40rem) 100vw, 64rem"
            />
          </div>
          {couverture.legende ? <figcaption>{couverture.legende}</figcaption> : null}
        </figure>
      ) : null}
      {paragraphesTexte(annonce.texte).map((paragraphe, index) => (
        <p key={index} className="texte">
          {paragraphe}
        </p>
      ))}
      {lienVideo ? (
        <p className="video-annonce">
          <a className="button-secondary" href={lienVideo} target="_blank" rel="noopener noreferrer">
            {libelleLienVideo(lienVideo)} (nouvel onglet)
          </a>
        </p>
      ) : null}
      {galerie.length > 0 ? (
        <ul className="galerie" aria-label="Autres photos">
          {galerie.map((photo) => (
            <li key={photo.url}>
              <figure>
                <div className="apercu">
                  <Image
                    src={photo.url}
                    alt={photo.texteAlternatif ?? ''}
                    fill
                    unoptimized
                    sizes="(max-width: 40rem) 100vw, 32rem"
                  />
                </div>
                {photo.legende ? <figcaption>{photo.legende}</figcaption> : null}
              </figure>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
