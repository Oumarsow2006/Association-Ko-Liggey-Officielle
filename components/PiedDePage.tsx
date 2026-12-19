import Image from 'next/image';
import Link from 'next/link';
import { contact, reseauxSociaux, siteConfig } from '@/lib/site';

/**
 * Pied de page public, en trois niveaux : la marque en tête ; les pages, les coordonnées et les réseaux ; les mentions.
 * Une coordonnée ou un réseau absent de la configuration n'est pas affiché : aucun texte provisoire n'apparaît sur le site.
 * Aucun accès au bureau ici.
 */
export function PiedDePage() {
  return (
    <footer className="site-footer">
      <div className="pied-grille">
        <div className="pied-marque">
          <Image className="pied-logo" src="/logo-ko-liggey.jpg" alt="" width={640} height={640} />
          <p className="pied-nom">{siteConfig.name}</p>
          <p className="pied-slogan">{siteConfig.slogan}</p>
          <p className="pied-presentation">{siteConfig.presentationCourte}</p>
        </div>

        <nav className="pied-pages" aria-labelledby="pied-pages">
          <h2 id="pied-pages">Pages du site</h2>
          <ul className="pied-liste">
            <li>
              <Link href="/association">Association</Link>
            </li>
            <li>
              <Link href="/annonces">Actualités et réalisations</Link>
            </li>
            <li>
              <Link href="/formations">Formations</Link>
            </li>
            <li>
              <Link href="/adherer">Adhérer</Link>
            </li>
          </ul>
        </nav>

        <section className="pied-contact" aria-labelledby="pied-contact">
          <h2 id="pied-contact">Contact</h2>
          <dl className="pied-coordonnees">
            {contact.courriel ? (
              <div>
                <dt>Courriel&nbsp;:</dt>{' '}
                <dd>
                  <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>
                </dd>
              </div>
            ) : null}
            {contact.telephone ? (
              <div>
                <dt>Téléphone&nbsp;:</dt>{' '}
                <dd>
                  <a href={`tel:${contact.telephone.replace(/\s+/g, '')}`}>{contact.telephone}</a>
                </dd>
              </div>
            ) : null}
            {contact.adresse ? (
              <div>
                <dt>Adresse&nbsp;:</dt>{' '}
                <dd>{contact.adresse}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        {reseauxSociaux.length > 0 ? (
          <section className="pied-reseaux" aria-labelledby="pied-reseaux">
            <h2 id="pied-reseaux">Réseaux sociaux officiels</h2>
            <ul className="pied-liste">
              {reseauxSociaux.map((reseau) => (
                <li key={reseau.url}>
                  <a href={reseau.url} rel="noopener noreferrer">
                    {reseau.nom}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <nav aria-label="Informations légales" className="pied-legal">
        <ul>
          <li>
            <Link href="/mentions-legales">Mentions légales</Link>
          </li>
          <li>
            <Link href="/confidentialite">Confidentialité</Link>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
