import Image from 'next/image';
import Link from 'next/link';
import { extraitTexte, formaterDateActualite, libelleCategorie } from '@/lib/actualites';
import type { ActualiteAccueil } from '@/lib/content';

/**
 * Cartes des actualités et réalisations, une par publication, la plus récente d’abord. Chaque carte est un seul lien
 * vers sa publication : catégorie, date, titre, court extrait, « Découvrir ». Avec une photo (la première), le texte
 * se lit sur un voile sombre ; sans photo, la carte garde un fond graphique aux couleurs de l’association, sans image
 * inventée. `vedette` élargit la première carte sur tablette (accueil).
 */
export function ListeActualites({
  actualites,
  niveauTitre,
  vedette = false,
}: {
  actualites: ActualiteAccueil[];
  niveauTitre: 'h2' | 'h3';
  vedette?: boolean;
}) {
  const Titre = niveauTitre;

  return (
    <ul className="cartes-actu">
      {actualites.map(({ annonce, photo }, index) => {
        const date = annonce.date_actualite;
        const extrait = extraitTexte(annonce.texte);
        return (
          <li key={annonce.id} className={vedette && index === 0 ? 'carte-actu carte-actu--vedette' : 'carte-actu'}>
            <Link
              href={`/annonces/${annonce.slug}`}
              className={photo ? 'carte-actu__lien carte-actu__lien--photo' : 'carte-actu__lien'}
            >
              {photo ? (
                <>
                  <Image
                    className="carte-actu__image"
                    src={photo.url}
                    alt=""
                    fill
                    unoptimized
                    sizes="(max-width: 40rem) 100vw, (max-width: 60rem) 50vw, 24rem"
                  />
                  <span className="carte-actu__voile" aria-hidden="true" />
                </>
              ) : null}
              <div className="carte-actu__haut">
                <span className="actualite__categorie">{libelleCategorie(annonce.categorie, annonce.categorie_precision)}</span>
                <time className="actualite__date" dateTime={date}>
                  {formaterDateActualite(date)}
                </time>
              </div>
              <div className="carte-actu__bas">
                <Titre className="carte-actu__titre">{annonce.titre}</Titre>
                {extrait ? <span className="carte-actu__extrait">{extrait}</span> : null}
                <span className="carte-actu__decouvrir">Découvrir</span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
