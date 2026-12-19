import type { Metadata } from 'next';
import Link from 'next/link';
import { signOut, signOutTousAppareils } from '@/app/connexion/actions';
import { BoutonConfirme } from '@/components/bureau/BoutonConfirme';
import { requireBoard } from '@/lib/auth';

/** Espace privé : pas d’indexation par les moteurs de recherche. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function BureauLayout({ children }: { children: React.ReactNode }) {
  await requireBoard();
  return (
    <div className="container">
      <nav aria-label="Espace du bureau" className="bureau-nav">
        <ul>
          <li>
            <Link href="/bureau">Tableau de bord</Link>
          </li>
          <li>
            <Link href="/bureau/annonces">Actualités et réalisations</Link>
          </li>
          <li>
            <Link href="/bureau/formations">Formations</Link>
          </li>
          <li>
            <Link href="/bureau/adhesions">Adhésions</Link>
          </li>
          <li>
            <Link href="/bureau/personnalisation">Personnalisation du site</Link>
          </li>
        </ul>
        <div className="bureau-session">
          <form action={signOut}>
            <button type="submit" className="button-secondary">
              Se déconnecter
            </button>
          </form>
          <form action={signOutTousAppareils}>
            <BoutonConfirme
              message="Déconnecter tous les appareils de ce compte ? Il faudra se reconnecter sur chacun, y compris sur cet appareil."
              className="bouton-texte"
            >
              Déconnecter tous mes appareils
            </BoutonConfirme>
          </form>
        </div>
      </nav>
      {children}
    </div>
  );
}
