'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cibleTabulation } from '@/lib/menu-focus';
import { siteConfig } from '@/lib/site';

/** Pages du menu mobile : les routes réelles du site. L'adhésion est le grand bouton du bas. */
const LIENS = [
  { href: '/', libelle: 'Accueil' },
  { href: '/association', libelle: 'Association' },
  { href: '/annonces', libelle: 'Actualités et réalisations' },
  { href: '/formations', libelle: 'Formations' },
];

/**
 * Menu des téléphones et tablettes : un bouton, puis un panneau plein écran. Le panneau se ferme avec son bouton,
 * avec Échap, ou au choix d'une page. Pendant qu'il est ouvert, la page ne défile pas et le focus reste dedans.
 * Sur ordinateur, le bouton et le panneau sont masqués (CSS) : la barre de liens reste celle de l'en-tête.
 */
export function MenuPrincipal() {
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const fermeture = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const { body } = document;
    const defilementAvant = body.style.overflow;
    const boutonOuverture = bouton.current;
    body.style.overflow = 'hidden';
    const fond = Array.from(document.querySelectorAll<HTMLElement>('main, footer'));
    for (const element of fond) element.inert = true;
    fermeture.current?.focus();

    function clavier(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOuvert(false);
        return;
      }
      if (event.key !== 'Tab' || !panneau.current) return;
      const focalisables = Array.from(panneau.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
      const cible = cibleTabulation(focalisables.indexOf(document.activeElement as HTMLElement), focalisables.length, event.shiftKey);
      if (cible !== null) {
        event.preventDefault();
        focalisables[cible].focus();
      }
    }
    document.addEventListener('keydown', clavier);
    return () => {
      document.removeEventListener('keydown', clavier);
      body.style.overflow = defilementAvant;
      for (const element of fond) element.inert = false;
      boutonOuverture?.focus();
    };
  }, [ouvert]);

  // Si la fenêtre devient assez large pour la barre de liens, le panneau se ferme.
  useEffect(() => {
    const ordinateur = window.matchMedia('(min-width: 64rem)');
    const fermerSiOrdinateur = () => {
      if (ordinateur.matches) setOuvert(false);
    };
    ordinateur.addEventListener('change', fermerSiOrdinateur);
    return () => ordinateur.removeEventListener('change', fermerSiOrdinateur);
  }, []);

  const fermer = () => setOuvert(false);

  return (
    <>
      <button
        ref={bouton}
        type="button"
        className="menu-mobile-bouton"
        aria-expanded={ouvert}
        aria-controls="menu-mobile"
        onClick={() => setOuvert((valeur) => !valeur)}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        <span>Menu</span>
      </button>

      {ouvert ? (
        <div id="menu-mobile" ref={panneau} className="menu-mobile" role="dialog" aria-modal="true" aria-label="Menu du site">
          <div className="menu-mobile-haut">
            <span className="menu-mobile-marque">{siteConfig.name}</span>
            <button ref={fermeture} type="button" className="menu-mobile-fermer" onClick={fermer}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
              <span>Fermer</span>
            </button>
          </div>

          <nav aria-label="Pages du site">
            <ul className="menu-mobile-liste">
              {LIENS.map((lien) => (
                <li key={lien.href}>
                  <Link href={lien.href} onClick={fermer}>
                    {lien.libelle}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <Link className="button menu-mobile-adherer" href="/adherer" onClick={fermer}>
            Adhérer
          </Link>
        </div>
      ) : null}
    </>
  );
}
