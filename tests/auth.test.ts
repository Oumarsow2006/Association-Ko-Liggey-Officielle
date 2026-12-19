import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock('@/lib/supabase/server', () => ({ createSessionClient: vi.fn() }));
// `cache` de React ne mémorise que pendant un rendu serveur. Ici on le remplace par une mémoire
// propre à chaque module : elle simule une requête unique et permet de compter les vérifications.
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T): T => {
      let memo: unknown;
      return ((...args: never[]) => (memo ??= fn(...args))) as T;
    },
  };
});

function fakeSession(user: { id: string } | null, isMember: boolean) {
  const getUser = vi.fn(async () => ({ data: { user } }));
  const rpc = vi.fn(async () => ({ data: isMember, error: null }));
  return { auth: { getUser }, rpc, getUser };
}

// Un module neuf à chaque test : la mémoire de `cache` repart de zéro.
async function charger() {
  vi.resetModules();
  const auth = await import('@/lib/auth');
  const server = await import('@/lib/supabase/server');
  return { auth, server };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('requireBoard', () => {
  it('redirige vers la connexion sans session', async () => {
    const { auth, server } = await charger();
    vi.mocked(server.createSessionClient).mockResolvedValue(fakeSession(null, false) as never);
    await expect(auth.requireBoard()).rejects.toThrow('REDIRECT:/connexion');
  });

  it('redirige avec un message d’accès quand le compte n’est pas membre du bureau', async () => {
    const { auth, server } = await charger();
    vi.mocked(server.createSessionClient).mockResolvedValue(fakeSession({ id: 'u1' }, false) as never);
    await expect(auth.requireBoard()).rejects.toThrow('REDIRECT:/connexion?erreur=acces');
  });

  it('renvoie l’identifiant d’un membre du bureau', async () => {
    const { auth, server } = await charger();
    vi.mocked(server.createSessionClient).mockResolvedValue(fakeSession({ id: 'u1' }, true) as never);
    await expect(auth.requireBoard()).resolves.toEqual({ userId: 'u1' });
  });
});

describe('vérification du bureau par requête', () => {
  it('le layout (requireBoard) et la page (boardSession) ne vérifient le compte qu’une fois', async () => {
    const { auth, server } = await charger();
    const session = fakeSession({ id: 'u1' }, true);
    vi.mocked(server.createSessionClient).mockResolvedValue(session as never);

    await auth.requireBoard();
    const { userId } = await auth.boardSession().then((s) => ({ userId: s.userId }));

    expect(userId).toBe('u1');
    expect(session.getUser).toHaveBeenCalledTimes(1);
    expect(session.rpc).toHaveBeenCalledTimes(1);
  });
});
