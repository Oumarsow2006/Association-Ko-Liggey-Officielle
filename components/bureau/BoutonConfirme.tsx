'use client';

import type { ReactNode } from 'react';

/**
 * Bouton d'envoi qui demande une confirmation avant de soumettre le formulaire.
 * Sert aux suppressions : une action irréversible ne part pas sur un clic accidentel (WCAG 3.3.4).
 */
export function BoutonConfirme({
  message,
  className,
  children,
}: {
  message: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(event) => {
        // Formulaire incomplet (case obligatoire non cochée) : le navigateur le signale, sans demander confirmation.
        if (event.currentTarget.form?.checkValidity() === false) return;
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
