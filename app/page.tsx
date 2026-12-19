import Image from 'next/image';
import Link from 'next/link';
import { AgendaFormations } from '@/components/AgendaFormations';
import { EtatVide, MESSAGE_INDISPONIBLE } from '@/components/EtatVide';
import { ListeActualites } from '@/components/ListeActualites';
import { comparerAgenda, isUpcoming, todayOnSite } from '@/lib/calendrier';
import { getAccueilAnnonces, getPhotoAccueil, getPublishedFormations } from '@/lib/content';
import { contact, permanence, siteConfig } from '@/lib/site';

// Rendu à chaque visite. Les actualités de l'accueil sont lues sans cache : une publication y apparaît tout de suite.
export const dynamic = 'force-dynamic';

/** Texte d’accroche, repris de la page de référence de l’association (information confirmée). */
const ACCROCHE = 'Nous accompagnons les jeunes, les femmes, les personnes détenues et les communautés locales vers plus de compétences, d’autonomie et de dignité.';

/** Chiffres de la page de référence, confirmés par l’association. */
const CHIFFRES = [
  { valeur: '500+', libelle: 'personnes accompagnées' },
  { valeur: '8+', libelle: 'sessions de formation et ateliers' },
  { valeur: '4', libelle: 'zones d’intervention', detail: 'Nouakchott · Nouadhibou · Sarendogou · Kiffa' },
];

/** Accès directs aux rubriques : une phrase qui décrit la page, sans fait nouveau. */
const ACCES = [
  { href: '/annonces', titre: 'Actualités et réalisations', texte: 'Les dernières actions de l’association, avec leur date.' },
  {
    href: '/association#actions',
    titre: 'Nos actions',
    texte: 'Éducation et numérique, insertion, action sociale et développement communautaire.',
  },
  { href: '/formations', titre: 'Formations', texte: 'Les formations et ateliers à venir, et leurs inscriptions.' },
];

export default async function HomePage() {
  const [actualites, formations, photoAccueil] = await Promise.all([
    getAccueilAnnonces(),
    getPublishedFormations(),
    getPhotoAccueil(),
  ]);
  const aujourdhui = todayOnSite();
  const aVenir = formations.ok
    ? formations.data.filter((f) => isUpcoming(f.date_debut, aujourdhui)).sort((a, b) => comparerAgenda(a, b, aujourdhui))
    : [];

  return (
    <>
      <section className="hero" aria-label="Bandeau principal">
        <div className="hero-inner">
          <div className="hero-texte">
            <h1>{siteConfig.slogan}</h1>
            <p className="hero-accroche">{ACCROCHE}</p>
            <div className="hero-actions">
              <Link className="button" href="/association#actions">
                Nos actions
              </Link>
              <Link className="button-secondary" href="/association">
                L’association
              </Link>
            </div>
          </div>
          {/* Photo enregistrée par le bureau (URL signée, donc sans optimisation), sinon la photo d’origine. */}
          <Image
            className="hero-photo"
            src={photoAccueil?.url ?? '/photo-association.jpg'}
            unoptimized={photoAccueil !== null}
            alt={photoAccueil?.texteAlternatif ?? 'Les membres de Ko Liggey réunis autour d’une activité associative'}
            width={1600}
            height={1063}
            priority
            sizes="(max-width: 40rem) 100vw, 26rem"
          />
        </div>
      </section>

      <div className="container">
        <nav aria-label="Accès rapide">
          <ul className="acces-rapide">
            {ACCES.map((acces) => (
              <li key={acces.href}>
                <Link href={acces.href}>
                  <span className="acces-rapide__titre">{acces.titre}</span>
                  <span className="acces-rapide__texte">{acces.texte}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="chiffres">
          <h2 id="chiffres">Depuis 2018, aux côtés des communautés.</h2>
          <ul className="chiffres">
            {CHIFFRES.map((chiffre) => (
              <li key={chiffre.valeur} className="chiffre">
                <span className="chiffre__valeur">{chiffre.valeur}</span>
                <span className="chiffre__libelle">{chiffre.libelle}</span>
                {chiffre.detail ? <span className="chiffre__detail">{chiffre.detail}</span> : null}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="presentation">
          <h2 id="presentation">Présentation</h2>
          <p className="texte-presentation">{siteConfig.presentation}</p>
        </section>

        <section aria-labelledby="annonces">
          <h2 id="annonces">Actualités et réalisations</h2>
          {!actualites.ok ? (
            <EtatVide>{MESSAGE_INDISPONIBLE}</EtatVide>
          ) : actualites.data.length === 0 ? (
            <EtatVide>Aucune actualité pour le moment.</EtatVide>
          ) : (
            <>
              <ListeActualites actualites={actualites.data} niveauTitre="h3" vedette />
              <p className="voir-tout">
                <Link className="button-secondary" href="/annonces">
                  Toutes les actualités et réalisations
                </Link>
              </p>
            </>
          )}
        </section>
      </div>

      <section className="bande-sable">
        <div className="container">
          <section aria-labelledby="formations">
            <h2 id="formations">Formations à venir</h2>
            {!formations.ok ? (
              <EtatVide>{MESSAGE_INDISPONIBLE}</EtatVide>
            ) : aVenir.length === 0 ? (
              <EtatVide>Aucune formation à venir pour le moment.</EtatVide>
            ) : (
              <>
                <AgendaFormations formations={aVenir.slice(0, 3)} today={aujourdhui} niveauTitre="h3" compact />
                <p className="voir-tout">
                  <Link className="button-secondary" href="/formations">
                    Toutes les formations
                  </Link>
                </p>
              </>
            )}
          </section>
        </div>
      </section>

      <div className="container">
        <section aria-labelledby="nous-contacter">
          <h2 id="nous-contacter">Nous contacter</h2>
          <p>{permanence}</p>
          <ul className="contact-liste">
            {contact.courriel ? (
              <li>
                <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>
              </li>
            ) : null}
            {contact.telephone ? (
              <li>
                <a href={`tel:${contact.telephone.replace(/\s+/g, '')}`}>{contact.telephone}</a>
              </li>
            ) : null}
            {contact.adresse ? <li>{contact.adresse}</li> : null}
          </ul>
        </section>
      </div>
    </>
  );
}
