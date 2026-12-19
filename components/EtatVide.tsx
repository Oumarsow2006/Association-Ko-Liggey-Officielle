import type { ReactNode } from 'react';

/** Message affiché au visiteur quand une donnée ne peut pas être lue. Ne révèle aucun détail technique. */
export const MESSAGE_INDISPONIBLE = 'Les informations ne sont pas disponibles pour le moment. Réessayez plus tard.';

export function EtatVide({ children }: { children: ReactNode }) {
  return <div className="empty-state">{children}</div>;
}
