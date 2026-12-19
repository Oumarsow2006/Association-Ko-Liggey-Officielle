import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MenuPrincipal } from '@/components/MenuPrincipal';
import { PiedDePage } from '@/components/PiedDePage';
import { siteConfig } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: siteConfig.name,
  description: 'Association Ko Liggey : actualités et réalisations, formations et adhésion.',
  icons: { icon: [{ url: '/logo-ko-liggey.jpg', type: 'image/jpeg' }] },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <header className="site-header">
          <Link className="brand" href="/">
            <Image
              src="/logo-ko-liggey-entete.jpg"
              alt=""
              width={640}
              height={640}
              priority
            />
            <span className="brand-texte">
              <span>{siteConfig.name}</span>
              <span className="brand-slogan">{siteConfig.slogan}</span>
            </span>
          </Link>
          <nav className="site-nav" aria-label="Navigation principale">
            <ul>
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
          <MenuPrincipal />
        </header>
        <main id="contenu">{children}</main>
        <PiedDePage />
      </body>
    </html>
  );
}
