import { afterEach, describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe('sitemap', () => {
  it('lists public pages and published content using the configured site URL', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test/';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://project.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-public-key';

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/annonces')) {
        return Response.json([{ slug: 'actualite-publiee' }]);
      }
      if (url.pathname.endsWith('/formations')) {
        return Response.json([{ slug: 'formation-publiee' }]);
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const urls = await sitemap();
    const locations = urls.map(({ url }) => url);

    expect(locations).toContain('https://example.test/');
    expect(locations).toContain('https://example.test/association');
    expect(locations).toContain('https://example.test/annonces/actualite-publiee');
    expect(locations).toContain('https://example.test/formations/formation-publiee');
    expect(locations).not.toContain('https://example.test/connexion');
    expect(locations.some((url) => url.includes('/bureau'))).toBe(false);

    const requests = fetchMock.mock.calls.map(([input]) => new URL(String(input)));
    const annonceRequest = requests.find((url) => url.pathname.endsWith('/annonces'));
    const formationRequest = requests.find((url) => url.pathname.endsWith('/formations'));
    expect(annonceRequest?.searchParams.get('publiee')).toBe('eq.true');
    expect(formationRequest?.searchParams.get('publiee')).toBe('eq.true');
    expect(formationRequest?.searchParams.get('archivee')).toBe('eq.false');
  });
});
