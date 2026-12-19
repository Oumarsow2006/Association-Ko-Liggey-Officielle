'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render: (element: HTMLElement, options: { sitekey: string }) => string;
  reset: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Protection anti-robots (Cloudflare Turnstile), rendue explicitement.
 * Le script est en mode `explicit` : `onReady` de next/script s'exécute quand il est chargé (et à chaque montage s'il l'est déjà),
 * donc on n'interroge plus `window` en boucle.
 * `resetWhen` : chaque nouvelle valeur (par exemple l'état du formulaire après un échec) réinitialise le widget,
 * car un jeton ne sert qu'une fois.
 */
export function Turnstile({ siteKey, resetWhen }: { siteKey: string; resetWhen: unknown }) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [indisponible, setIndisponible] = useState(false);

  const afficher = () => {
    if (widgetId.current === null && window.turnstile && container.current) {
      widgetId.current = window.turnstile.render(container.current, { sitekey: siteKey });
    }
  };

  useEffect(() => {
    if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
  }, [resetWhen]);

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={afficher}
        onError={() => setIndisponible(true)}
      />
      <div ref={container} />
      {indisponible && <p role="alert">Le contrôle anti-robots n’a pas pu se charger. Rechargez la page.</p>}
    </>
  );
}
