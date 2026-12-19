import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/invitation/[token]/route';
import { findUsableInvitation } from '@/lib/membership';

vi.mock('@/lib/membership', () => ({ findUsableInvitation: vi.fn() }));

const SITE = 'https://ko-liggey.example';

function lien(token: string) {
  return GET(new NextRequest(`${SITE}/invitation/${token}`), { params: Promise.resolve({ token }) });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('lien d’invitation /invitation/[jeton]', () => {
  it('un lien valide redirige vers /adhesion, sans jeton dans l’adresse', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    const r = await lien('jeton-secret');
    expect(findUsableInvitation).toHaveBeenCalledWith('jeton-secret');
    expect(r.status).toBe(303);
    expect(r.headers.get('location')).toBe(`${SITE}/adhesion`);
  });

  it('pose le jeton dans un cookie httpOnly, limité à /adhesion et valable 30 minutes', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    const r = await lien('jeton-secret');
    const cookie = r.cookies.get('ko_invitation');
    expect(cookie?.value).toBe('jeton-secret');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('lax');
    expect(cookie?.path).toBe('/adhesion');
    expect(cookie?.maxAge).toBe(30 * 60);
  });

  it('n’autorise aucun référent et ne met pas la réponse en cache', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    const r = await lien('jeton-secret');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('un lien invalide redirige vers /adhesion sans poser de jeton', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue(null);
    const r = await lien('jeton-faux');
    expect(r.status).toBe(303);
    expect(r.headers.get('location')).toBe(`${SITE}/adhesion`);
    expect(r.cookies.get('ko_invitation')?.value ?? '').toBe('');
  });
});
