'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

/** Bouton d'envoi : désactivé pendant l'envoi pour éviter les doubles soumissions. */
export function SubmitButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="button" disabled={pending} aria-disabled={pending}>
      {pending ? 'Envoi en cours…' : children}
    </button>
  );
}
