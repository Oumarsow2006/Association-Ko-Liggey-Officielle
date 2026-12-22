import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MenuPrincipal } from '@/components/MenuPrincipal';
import { PiedDePage } from '@/components/PiedDePage';
import { siteConfig } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: 'Association Ko Liggey',
  applicationName: 'Association Ko Liggey',
  description: 'Association Ko Liggey : actualités et réalisations, formations et adhésion.',
  openGraph: {
    title: 'Association Ko Liggey',
    siteName: 'Association Ko Liggey',
    url: 'https://association-ko-liggey.vercel.app/',
    type: 'website',
  },
  icons: { icon: [{ url: '/logo-ko-liggey.jpg', type: 'image/jpeg' }] },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Association Ko Liggey',
  alternateName: 'Ko Liggey',
  url: 'https://association-ko-liggey.vercel.app/',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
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
