import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock('@/lib/supabase/server', () => ({ createSessionClient: vi.fn() }));

import { signIn, signOut, signOutTousAppareils } from '@/app/connexion/actions';
import { createSessionClient } from '@/lib/supabase/server';
import { SESSION_COOKIE_OPTIONS } from '@/lib/supabase/session-cookies';

const MOT_DE_PASSE_TEST = 'mot-de-passe-de-test';

function formulaire(courriel: string, motDePasse: string): FormData {
  const data = new FormData();
  data.set('courriel', courriel);
  data.set('motdepasse', motDePasse);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('déconnexion', () => {
  it('ferme la session de cet appareil seulement, puis renvoie vers la connexion avec un message', async () => {
    const signOutSession = vi.fn(async () => ({ error: null }));
    vi.mocked(createSessionClient).mockResolvedValue({ auth: { signOut: signOutSession } } as never);

    await expect(signOut()).rejects.toThrow('REDIRECT:/connexion?message=deconnecte');
    expect(signOutSession).toHaveBeenCalledTimes(1);
    expect(signOutSession).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('renvoie vers la connexion même sans client Supabase', async () => {
    vi.mocked(createSessionClient).mockResolvedValue(null);

    await expect(signOut()).rejects.toThrow('REDIRECT:/connexion?message=deconnecte');
  });

  it('ferme tous les appareils du membre seulement sur demande explicite, avec un message distinct', async () => {
    const signOutSession = vi.fn(async () => ({ error: null }));
    vi.mocked(createSessionClient).mockResolvedValue({ auth: { signOut: signOutSession } } as never);

    await expect(signOutTousAppareils()).rejects.toThrow('REDIRECT:/connexion?message=deconnecte-partout');
    expect(signOutSession).toHaveBeenCalledWith({ scope: 'global' });
  });

  it('renvoie vers la connexion pour « tous les appareils » même sans client Supabase', async () => {
    vi.mocked(createSessionClient).mockResolvedValue(null);

    await expect(signOutTousAppareils()).rejects.toThrow('REDIRECT:/connexion?message=deconnecte-partout');
  });
});

describe('connexion', () => {
  it('refuse un formulaire incomplet sans appeler Supabase', async () => {
    const signInPassword = vi.fn();
    vi.mocked(createSessionClient).mockResolvedValue({ auth: { signInWithPassword: signInPassword } } as never);

    const etat = await signIn({ courriel: '' }, formulaire('membre@example.invalid', ''));

    expect(etat).toEqual({ erreur: 'identifiants', courriel: 'membre@example.invalid' });
    expect(signInPassword).not.toHaveBeenCalled();
  });

  it('garde le courriel après un mauvais mot de passe, sans renvoyer le mot de passe', async () => {
    const signInPassword = vi.fn(async () => ({ error: { message: 'Invalid login credentials' } }));
    vi.mocked(createSessionClient).mockResolvedValue({ auth: { signInWithPassword: signInPassword } } as never);

    const etat = await signIn({ courriel: '' }, formulaire('membre@example.invalid', MOT_DE_PASSE_TEST));

    expect(etat).toEqual({ erreur: 'identifiants', courriel: 'membre@example.invalid' });
    expect(JSON.stringify(etat)).not.toContain(MOT_DE_PASSE_TEST);
  });

  it('déconnecte cet appareil et refuse un compte qui n’est pas membre du bureau', async () => {
    const signOutSession = vi.fn(async () => ({ error: null }));
    const client = {
      auth: {
        signInWithPassword: vi.fn(async () => ({ error: null })),
        signOut: signOutSession,
      },
      rpc: vi.fn(async () => ({ data: false, error: null })),
    };
    vi.mocked(createSessionClient).mockResolvedValue(client as never);

    const etat = await signIn({ courriel: '' }, formulaire('autre@example.invalid', MOT_DE_PASSE_TEST));

    expect(etat).toEqual({ erreur: 'acces', courriel: 'autre@example.invalid' });
    expect(signOutSession).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('redirige vers le bureau pour un membre', async () => {
    const client = {
      auth: { signInWithPassword: vi.fn(async () => ({ error: null })) },
      rpc: vi.fn(async () => ({ data: true, error: null })),
    };
    vi.mocked(createSessionClient).mockResolvedValue(client as never);

    await expect(signIn({ courriel: '' }, formulaire('membre@example.invalid', MOT_DE_PASSE_TEST))).rejects.toThrow(
      'REDIRECT:/bureau',
    );
  });

  it('signale une connexion indisponible sans client Supabase', async () => {
    vi.mocked(createSessionClient).mockResolvedValue(null);

    const etat = await signIn({ courriel: '' }, formulaire('membre@example.invalid', MOT_DE_PASSE_TEST));

    expect(etat).toEqual({ erreur: 'config', courriel: 'membre@example.invalid' });
  });
});

describe('cookies de session', () => {
  it('ne sont pas lisibles par les scripts de la page', () => {
    expect(SESSION_COOKIE_OPTIONS.httpOnly).toBe(true);
  });

  it('valent pour tout le site', () => {
    expect(SESSION_COOKIE_OPTIONS.path).toBe('/');
  });
});
