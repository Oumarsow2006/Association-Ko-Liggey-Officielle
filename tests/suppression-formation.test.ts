import { describe, it, expect, beforeEach, vi } from 'vitest';
import { revalidatePath } from 'next/cache';
import { boardSession } from '@/lib/auth';
import { supprimerFormation } from '@/app/bureau/formations/[id]/actions';

// Suppression d'une formation : la session du bureau est un faux client ; la base (fonction
// `supprimer_formation`) est simulée par la réponse de `rpc`.

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ boardSession: vi.fn() }));

type Reponse = { data?: unknown; error?: { message: string } | null };

function session(reponse: Reponse = {}) {
  const client = {
    rpc: vi.fn(async (_nom: string, _args: unknown) => ({ data: null, error: null, ...reponse })),
  };
  vi.mocked(boardSession).mockResolvedValue({ supabase: client, userId: 'membre' } as never);
  return client;
}

function fd(entrees: Record<string, string>): FormData {
  const form = new FormData();
  for (const [cle, valeur] of Object.entries(entrees)) form.append(cle, valeur);
  return form;
}

/** Lance une action et renvoie l'adresse vers laquelle elle redirige. */
async function redirige(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    const url = /^REDIRECT (.*)$/.exec(error instanceof Error ? error.message : '');
    if (url) return url[1];
    throw error;
  }
  throw new Error('Aucune redirection');
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('supprimer une formation', () => {
  it('ne supprime rien sans la confirmation explicite', async () => {
    const client = session();
    expect(await redirige(supprimerFormation('f1', fd({ demandes: '2' })))).toBe(
      '/bureau/formations/f1?message=confirmation',
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('transmet le décompte affiché à la base, puis revient à la liste', async () => {
    const client = session({ data: 2 });
    expect(await redirige(supprimerFormation('f1', fd({ confirmation: 'on', demandes: '2' })))).toBe(
      '/bureau/formations?message=supprimee',
    );
    expect(client.rpc).toHaveBeenCalledWith('supprimer_formation', { p_id: 'f1', p_demandes_attendues: 2 });
  });

  it('rafraîchit les pages publiques des formations, pour qu’elles ne montrent plus la formation supprimée', async () => {
    session({ data: 0 });
    await redirige(supprimerFormation('f1', fd({ confirmation: 'on', demandes: '0' })));
    expect(revalidatePath).toHaveBeenCalledWith('/formations', 'layout');
    expect(revalidatePath).toHaveBeenCalledWith('/');
  });

  it('refuse un décompte qui n’est pas un nombre, sans appeler la base', async () => {
    const client = session();
    expect(await redirige(supprimerFormation('f1', fd({ confirmation: 'on', demandes: 'deux' })))).toBe(
      '/bureau/formations/f1?message=erreur',
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('signale un décompte périmé : une demande est arrivée, rien n’est supprimé', async () => {
    session({ error: { message: 'demandes_modifiees' } });
    expect(await redirige(supprimerFormation('f1', fd({ confirmation: 'on', demandes: '2' })))).toBe(
      '/bureau/formations/f1?message=demandes_modifiees',
    );
  });

  it('signale une formation introuvable pour cet espace', async () => {
    session({ error: { message: 'formation introuvable' } });
    expect(await redirige(supprimerFormation('f1', fd({ confirmation: 'on', demandes: '0' })))).toBe(
      '/bureau/formations/f1?message=introuvable',
    );
  });

  it('signale toute autre erreur sans prétendre que la suppression a réussi', async () => {
    session({ error: { message: 'panne' } });
    expect(await redirige(supprimerFormation('f1', fd({ confirmation: 'on', demandes: '0' })))).toBe(
      '/bureau/formations/f1?message=erreur',
    );
  });
});
