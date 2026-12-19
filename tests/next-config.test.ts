import { describe, it, expect } from 'vitest';
import nextConfig from '../next.config';

describe('en-têtes de sécurité (next.config.ts)', () => {
  it('la règle générale interdit l’affichage dans un cadre et le typage MIME deviné', async () => {
    const regles = await nextConfig.headers!();
    const generale = regles.find((r) => r.source === '/:path*');
    expect(generale?.headers).toEqual(
      expect.arrayContaining([
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ]),
    );
  });

  it('une action serveur accepte un envoi de quatre photos de 5 Mo, enveloppe comprise', () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe('22mb');
  });

  it('aucune règle de configuration ne fixe le référent : celui du lien d’invitation ne peut pas être écrasé', async () => {
    const regles = await nextConfig.headers!();
    expect(regles.some((r) => r.headers.some((h) => h.key === 'Referrer-Policy'))).toBe(false);
  });
});
