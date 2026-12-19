import { describe, it, expect, afterEach, vi } from 'vitest';
import { verifyTurnstile } from '@/lib/turnstile';

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('verifyTurnstile sans clé secrète', () => {
  it('refuse en production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    delete process.env.TURNSTILE_SECRET_KEY;
    await expect(verifyTurnstile('jeton', null)).resolves.toBe(false);
  });

  it('accepte en développement, avec un avertissement', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    delete process.env.TURNSTILE_SECRET_KEY;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(verifyTurnstile('jeton', null)).resolves.toBe(true);
    expect(warn).toHaveBeenCalled();
  });
});

describe('verifyTurnstile avec une clé secrète', () => {
  it('refuse sans jeton, sans appeler Cloudflare', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-de-test';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(verifyTurnstile('', null)).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepte quand Cloudflare répond success: true', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-de-test';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true }))));
    await expect(verifyTurnstile('jeton', '203.0.113.7')).resolves.toBe(true);
  });

  it('refuse quand Cloudflare répond success: false', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-de-test';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: false }))));
    await expect(verifyTurnstile('jeton', null)).resolves.toBe(false);
  });

  it('refuse si la vérification échoue (réseau coupé)', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-de-test';
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('fetch failed');
    }));
    await expect(verifyTurnstile('jeton', null)).resolves.toBe(false);
  });

  it('refuse quand Cloudflare ne répond pas dans le délai, et annule la requête', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'secret-de-test';
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('Délai dépassé', 'AbortError')));
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const verification = verifyTurnstile('jeton', null);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(verification).resolves.toBe(false);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
