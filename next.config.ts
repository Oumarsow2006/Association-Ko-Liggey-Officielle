import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      // Par défaut 1 Mo : trop peu pour un envoi de quatre photos de 5 Mo (app/bureau/annonces/actions.ts).
      bodySizeLimit: '22mb',
    },
  },
  async headers() {
    // Pas de Referrer-Policy ici : Next applique ces en-têtes après ceux des routes et écraserait celui du lien
    // d'invitation (app/invitation/[token]/route.ts, no-referrer). Les autres pages gardent la valeur par défaut
    // des navigateurs, strict-origin-when-cross-origin.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
