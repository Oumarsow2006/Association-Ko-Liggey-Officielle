import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { boardSession } from '@/lib/auth';
import { hashToken } from '@/lib/invitation';
import { createAdminClient } from '@/lib/supabase/admin';
import { saveFormation } from '@/app/bureau/formations/[id]/actions';
import { createFormation } from '@/app/bureau/formations/actions';
import { retenirDemande, mettreEnAttente } from '@/app/bureau/formations/[id]/demandes/actions';
import { accepterAdhesion, creerInvitation, refuserAdhesion } from '@/app/bureau/adhesions/actions';
import { setPublication } from '@/app/bureau/annonces/actions';

// Régressions des actions du bureau. La session est remplacée par un faux client Supabase
// qui renvoie des résultats fixes et note chaque écriture (insert, update, delete).

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('@/lib/auth', () => ({ boardSession: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }));

type Result = { data?: unknown; error?: unknown };
/** Résultats par table (`demandes_adhesion`) ou par écriture (`demandes_adhesion.delete`, prioritaire). */
type Tables = Record<string, Result>;
const VIDE: Result = { data: null, error: null };

let ecritures: string[] = [];

/** Requête chaînable. Chaque écriture est notée ; `await` donne le résultat fixé. */
class Requete {
  private operation: string | null = null;

  constructor(
    private readonly table: string,
    private readonly tables: Tables,
  ) {}
  select() {
    return this;
  }
  eq() {
    return this;
  }
  neq() {
    return this;
  }
  order() {
    return this;
  }
  maybeSingle() {
    return this;
  }
  is() {
    return this;
  }
  limit() {
    return this;
  }
  insert(_ligne?: unknown) {
    return this.ecrit('insert');
  }
  update(_valeurs?: unknown) {
    return this.ecrit('update');
  }
  delete() {
    return this.ecrit('delete');
  }
  then(resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) {
    const cle = this.operation ? `${this.table}.${this.operation}` : null;
    const resultat = (cle && this.tables[cle]) || this.tables[this.table] || VIDE;
    return Promise.resolve(resultat).then(resolve, reject);
  }
  private ecrit(operation: string) {
    this.operation = operation;
    ecritures.push(`${this.table}.${operation}`);
    return this;
  }
}

/** Prépare la session du bureau : résultats par table, et résultat de la fonction `rpc`. */
function session(tables: Tables = {}, rpc: Result = VIDE) {
  ecritures = [];
  const client = {
    from: vi.fn((table: string) => new Requete(table, tables)),
    rpc: vi.fn(async (_nom: string, _args: unknown) => rpc),
  };
  vi.mocked(boardSession).mockResolvedValue({ supabase: client, userId: 'membre' } as never);
  return client;
}

/** Prépare le client `service_role` : `insert` renvoie `erreur` si elle est donnée. */
function adminAvec(erreur: { message: string } | null = null) {
  const insert = vi.fn(async (_ligne: Record<string, unknown>) => ({ error: erreur }));
  const client = { from: vi.fn((_table: string) => ({ insert })) };
  vi.mocked(createAdminClient).mockReturnValue(client as never);
  return { client, insert };
}

beforeEach(() => {
  vi.clearAllMocks();
  session();
  vi.mocked(createAdminClient).mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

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

describe('accepter une demande d’adhésion', () => {
  it('confirme l’acceptation quand une ligne a été mise à jour', async () => {
    session({ demandes_adhesion: { data: [{ id: 'a1' }], error: null } });
    expect(await redirige(accepterAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=acceptee');
  });

  it('ne confirme pas une acceptation qui n’a rien modifié', async () => {
    session({ demandes_adhesion: { data: [], error: null } });
    expect(await redirige(accepterAdhesion(fd({ id: 'absente' })))).toBe('/bureau/adhesions?message=introuvable');
  });

  it('signale l’erreur de la base', async () => {
    session({ demandes_adhesion: { data: null, error: { message: 'panne' } } });
    expect(await redirige(accepterAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=erreur');
  });
});

describe('publier ou masquer une annonce', () => {
  it('ne confirme pas une annonce introuvable', async () => {
    session({ annonces: { data: [], error: null } });
    expect(await redirige(setPublication(fd({ id: 'absente', publiee: 'true' })))).toBe(
      '/bureau/annonces?message=introuvable',
    );
  });

  it('confirme la modification quand une ligne a été mise à jour', async () => {
    session({ annonces: { data: [{ id: 'n1' }], error: null } });
    expect(await redirige(setPublication(fd({ id: 'n1', publiee: 'true' })))).toBe(
      '/bureau/annonces?message=enregistre',
    );
  });
});

describe('mettre une demande en liste d’attente', () => {
  it('ne confirme pas une demande introuvable', async () => {
    session({ demandes_formation: { data: [], error: null } });
    expect(await redirige(mettreEnAttente(fd({ formationId: 'f1', id: 'absente' })))).toBe(
      '/bureau/formations/f1/demandes?message=introuvable',
    );
  });
});

describe('retenir une demande', () => {
  it('retient la demande quand une place est libre, la décision se prend dans la base', async () => {
    const client = session({}, { data: 'retenue', error: null });
    expect(await redirige(retenirDemande(fd({ formationId: 'f1', id: 'd1' })))).toBe(
      '/bureau/formations/f1/demandes?message=retenue',
    );
    expect(client.rpc).toHaveBeenCalledWith('retenir_demande', { p_demande: 'd1' });
    expect(client.from).not.toHaveBeenCalled();
  });

  it('met la demande en liste d’attente quand la formation est pleine', async () => {
    session({}, { data: 'liste_attente', error: null });
    expect(await redirige(retenirDemande(fd({ formationId: 'f1', id: 'd2' })))).toBe(
      '/bureau/formations/f1/demandes?message=attente',
    );
  });

  it('ne confirme rien quand la demande n’est pas visible', async () => {
    session({}, { data: null, error: null });
    expect(await redirige(retenirDemande(fd({ formationId: 'f1', id: 'absente' })))).toBe(
      '/bureau/formations/f1/demandes?message=introuvable',
    );
  });

  it('signale l’erreur de la fonction', async () => {
    session({}, { data: null, error: { message: 'panne' } });
    expect(await redirige(retenirDemande(fd({ formationId: 'f1', id: 'd1' })))).toBe(
      '/bureau/formations/f1/demandes?message=erreur',
    );
  });
});

const ID_ANCIEN = '33333333-3333-4333-8333-333333333333';
const ID_PRENOM = '44444444-4444-4444-8444-444444444444';
const ID_NOM = '55555555-5555-4555-8555-555555555555';
const ID_COURRIEL = '66666666-6666-4666-8666-666666666666';
const ID_NIVEAU = '77777777-7777-4777-8777-777777777777';

/** Les trois champs par défaut, tels que le formulaire d’édition les envoie. */
const CHAMPS_DEFAUT = {
  'champs[0][cle]': 'prenom',
  'champs[0][libelle]': 'Prénom',
  'champs[0][type]': 'text',
  'champs[1][cle]': 'nom',
  'champs[1][libelle]': 'Nom',
  'champs[1][type]': 'text',
  'champs[2][cle]': 'courriel',
  'champs[2][libelle]': 'Courriel',
  'champs[2][type]': 'text',
};

describe('enregistrer une formation', () => {
  it('refuse un champ « cases à cocher » sans option, et n’écrit rien', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    const formulaire = fd({ titre: 'Stage', 'champs[0][libelle]': 'Outils', 'champs[0][type]': 'multi' });
    expect(await redirige(saveFormation('f1', formulaire))).toBe('/bureau/formations/f1?message=choix');
    expect(client.rpc).not.toHaveBeenCalled();
    expect(ecritures).toEqual([]);
  });

  it('refuse un champ « choix » sans option, et n’écrit rien', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    const formulaire = fd({ titre: 'Stage', 'champs[0][libelle]': 'Niveau', 'champs[0][type]': 'choice' });
    expect(await redirige(saveFormation('f1', formulaire))).toBe('/bureau/formations/f1?message=choix');
    expect(client.rpc).not.toHaveBeenCalled();
    expect(ecritures).toEqual([]);
  });

  it('une liste de champs modifiée passe par la fonction atomique, avec les champs par défaut et sans suppression à part', async () => {
    const client = session(
      { champs_formulaire: { data: [{ id: ID_ANCIEN, libelle: 'Ancien', type: 'text', obligatoire: false, options: null, ordre: 0 }], error: null } },
      { data: null, error: null },
    );
    const formulaire = fd({
      titre: 'Stage',
      ...CHAMPS_DEFAUT,
      'champs[3][libelle]': 'Niveau',
      'champs[3][type]': 'choice',
      'champs[3][options][0]': 'A',
      'champs[3][options][1]': 'B',
    });
    expect(await redirige(saveFormation('f1', formulaire))).toBe('/bureau/formations/f1?message=enregistre');
    const [, args] = client.rpc.mock.calls[0];
    expect(args).toEqual(expect.objectContaining({ p_id: 'f1', p_titre: 'Stage', p_remplacer_champs: true }));
    expect((args as { p_champs: unknown[] }).p_champs).toHaveLength(4);
    expect((args as { p_champs: unknown[] }).p_champs[3]).toEqual({
      id: null,
      cle: null,
      libelle: 'Niveau',
      type: 'choice',
      obligatoire: false,
      aide: null,
      options: ['A', 'B'],
      ordre: 3,
    });
    expect(ecritures).toEqual([]);
  });

  it('une liste de champs identique ne demande pas de remplacement', async () => {
    const client = session(
      {
        champs_formulaire: {
          data: [
            { id: ID_PRENOM, cle: 'prenom', libelle: 'Prénom', type: 'text', obligatoire: true, options: null, aide: null, ordre: 0 },
            { id: ID_NOM, cle: 'nom', libelle: 'Nom', type: 'text', obligatoire: true, options: null, aide: null, ordre: 1 },
            { id: ID_COURRIEL, cle: 'courriel', libelle: 'Courriel', type: 'text', obligatoire: true, options: null, aide: null, ordre: 2 },
            { id: ID_NIVEAU, libelle: 'Niveau', type: 'choice', obligatoire: false, options: ['A', 'B'], aide: null, ordre: 3 },
          ],
          error: null,
        },
      },
      { data: null, error: null },
    );
    const formulaire = fd({
      titre: 'Stage',
      'champs[0][id]': ID_PRENOM,
      'champs[0][cle]': 'prenom',
      'champs[0][libelle]': 'Prénom',
      'champs[0][obligatoire]': 'on',
      'champs[1][id]': ID_NOM,
      'champs[1][cle]': 'nom',
      'champs[1][libelle]': 'Nom',
      'champs[2][id]': ID_COURRIEL,
      'champs[2][cle]': 'courriel',
      'champs[2][libelle]': 'Courriel',
      'champs[3][id]': ID_NIVEAU,
      'champs[3][libelle]': 'Niveau',
      'champs[3][type]': 'choice',
      'champs[3][options][0]': 'A',
      'champs[3][options][1]': 'B',
    });
    await redirige(saveFormation('f1', formulaire));
    expect(client.rpc).toHaveBeenCalledWith('enregistrer_formation', expect.objectContaining({ p_remplacer_champs: false }));
  });

  it('nom et courriel restent obligatoires, même si le formulaire les envoie facultatifs', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    await redirige(saveFormation('f1', fd({ titre: 'Stage', ...CHAMPS_DEFAUT })));
    const [, args] = client.rpc.mock.calls[0];
    const champs = (args as { p_champs: { cle: string; obligatoire: boolean }[] }).p_champs;
    expect(champs.map((c) => [c.cle, c.obligatoire])).toEqual([
      ['prenom', false],
      ['nom', true],
      ['courriel', true],
    ]);
  });

  it('une liste sans prénom, nom ou courriel est refusée, sans rien écrire', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    expect(await redirige(saveFormation('f1', fd({ titre: 'Stage', 'champs[0][libelle]': 'Niveau' })))).toBe(
      '/bureau/formations/f1?message=champs_defaut',
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('refuse l’enregistrement tant que la migration 0010 n’est pas appliquée, sans rien écrire', async () => {
    const client = session({
      champs_formulaire: { data: null, error: { message: 'column champs_formulaire.cle does not exist', code: '42703' } },
    });
    expect(await redirige(saveFormation('f1', fd({ titre: 'Stage', ...CHAMPS_DEFAUT })))).toBe(
      '/bureau/formations/f1?message=migration',
    );
    expect(client.rpc).not.toHaveBeenCalled();
    expect(ecritures).toEqual([]);
  });

  it('une erreur de lecture des champs n’enregistre rien : on ne devine pas', async () => {
    const client = session({ champs_formulaire: { data: null, error: { message: 'panne' } } });
    expect(await redirige(saveFormation('f1', fd({ titre: 'Stage', ...CHAMPS_DEFAUT })))).toBe('/bureau/formations/f1?message=erreur');
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('une erreur de la fonction est signalée, pas confirmée', async () => {
    session({ champs_formulaire: { data: [], error: null } }, { data: null, error: { message: 'formation introuvable' } });
    expect(await redirige(saveFormation('f1', fd({ titre: 'Stage', ...CHAMPS_DEFAUT })))).toBe('/bureau/formations/f1?message=erreur');
  });

  it('transmet la date de début, ou null si elle est vide', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    await redirige(saveFormation('f1', fd({ titre: 'Stage', date_debut: '2027-03-01', ...CHAMPS_DEFAUT })));
    expect(client.rpc).toHaveBeenLastCalledWith('enregistrer_formation', expect.objectContaining({ p_date_debut: '2027-03-01' }));
    await redirige(saveFormation('f1', fd({ titre: 'Stage', date_debut: '', ...CHAMPS_DEFAUT })));
    expect(client.rpc).toHaveBeenLastCalledWith('enregistrer_formation', expect.objectContaining({ p_date_debut: null }));
  });

  it('refuse une date de début impossible, sans rien écrire', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    expect(await redirige(saveFormation('f1', fd({ titre: 'Stage', date_debut: '2027-02-30' })))).toBe('/bureau/formations/f1?message=date');
    expect(client.rpc).not.toHaveBeenCalled();
  });
});

describe('lien YouTube d’une formation', () => {
  const CANONIQUE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  it('enregistre le lien sous sa forme canonique, et null quand le champ est vide', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    expect(
      await redirige(saveFormation('f1', fd({ titre: 'Stage', lien_youtube: 'https://youtu.be/dQw4w9WgXcQ', ...CHAMPS_DEFAUT }))),
    ).toBe('/bureau/formations/f1?message=enregistre');
    expect(client.rpc).toHaveBeenLastCalledWith('enregistrer_formation', expect.objectContaining({ p_lien_youtube: CANONIQUE }));

    await redirige(saveFormation('f1', fd({ titre: 'Stage', lien_youtube: '', ...CHAMPS_DEFAUT })));
    expect(client.rpc).toHaveBeenLastCalledWith('enregistrer_formation', expect.objectContaining({ p_lien_youtube: null }));
  });

  it('refuse un lien non reconnu, sans rien écrire', async () => {
    const client = session({ champs_formulaire: { data: [], error: null } }, { data: null, error: null });
    expect(
      await redirige(saveFormation('f1', fd({ titre: 'Stage', lien_youtube: 'https://example.invalid/video', ...CHAMPS_DEFAUT }))),
    ).toBe('/bureau/formations/f1?message=lien_youtube');
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('sans la migration 0012, rien n’est enregistré et le bureau le voit', async () => {
    session(
      { champs_formulaire: { data: [], error: null } },
      { data: null, error: { message: 'Could not find the function', code: 'PGRST202' } },
    );
    expect(await redirige(saveFormation('f1', fd({ titre: 'Stage', lien_youtube: '', ...CHAMPS_DEFAUT })))).toBe(
      '/bureau/formations/f1?message=migration_youtube',
    );
  });
});

describe('créer une formation avec un lien YouTube', () => {
  /** Client dont l'insertion renvoie `erreur` (ou réussit) : c'est la seule requête de cette action. */
  function clientCreation(erreur: { message: string; code?: string } | null = null) {
    const insert = vi.fn((_ligne: Record<string, unknown>) => ({
      select: () => ({ single: async () => (erreur ? { data: null, error: erreur } : { data: { id: 'nouvelle' }, error: null }) }),
    }));
    const client = { from: vi.fn((_table: string) => ({ insert })) };
    vi.mocked(boardSession).mockResolvedValue({ supabase: client, userId: 'membre' } as never);
    return insert;
  }

  it('sans lien, la ligne créée ne contient pas la colonne lien_youtube', async () => {
    const insert = clientCreation();
    expect(await redirige(createFormation(fd({ titre: 'Stage' })))).toBe('/bureau/formations/nouvelle?message=cree');
    expect(insert.mock.calls[0][0]).not.toHaveProperty('lien_youtube');
  });

  it('avec un lien valide, la ligne créée reçoit le lien canonique', async () => {
    const insert = clientCreation();
    await redirige(createFormation(fd({ titre: 'Stage', lien_youtube: 'https://www.youtube.com/embed/dQw4w9WgXcQ' })));
    expect(insert.mock.calls[0][0]).toEqual(
      expect.objectContaining({ lien_youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }),
    );
  });

  it('refuse un lien non reconnu, sans créer la formation', async () => {
    const insert = clientCreation();
    expect(await redirige(createFormation(fd({ titre: 'Stage', lien_youtube: 'http://www.youtube.com/watch?v=dQw4w9WgXcQ' })))).toBe(
      '/bureau/formations?message=lien_youtube',
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it('sans la migration 0012, la création avec lien est signalée', async () => {
    clientCreation({ message: 'Could not find the lien_youtube column of formations', code: 'PGRST204' });
    expect(await redirige(createFormation(fd({ titre: 'Stage', lien_youtube: 'https://youtu.be/dQw4w9WgXcQ' })))).toBe(
      '/bureau/formations?message=migration_youtube',
    );
  });
});

describe('créer une invitation', () => {
  it('refuse une adresse courriel invalide, sans rien écrire', async () => {
    const { insert } = adminAvec();
    const r = await creerInvitation({ status: 'idle' }, fd({ courriel: 'pas-un-courriel' }));
    expect(r).toEqual({ status: 'error', message: 'Adresse courriel invalide.' });
    expect(insert).not.toHaveBeenCalled();
  });

  it('refuse sans adresse du site, car le lien ne pourrait pas être construit', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    const { insert } = adminAvec();
    const r = await creerInvitation({ status: 'idle' }, fd({ courriel: 'nouvelle@example.invalid' }));
    expect(r.status).toBe('error');
    if (r.status === 'error') expect(r.message).toContain('NEXT_PUBLIC_SITE_URL');
    expect(insert).not.toHaveBeenCalled();
  });

  it('refuse si la configuration Supabase est absente', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ko-liggey.example');
    vi.mocked(createAdminClient).mockReturnValue(null);
    const r = await creerInvitation({ status: 'idle' }, fd({ courriel: 'nouvelle@example.invalid' }));
    expect(r).toEqual({ status: 'error', message: 'La configuration Supabase est absente.' });
  });

  it('signale l’échec de l’insertion, sans renvoyer de lien', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ko-liggey.example');
    adminAvec({ message: 'panne' });
    const r = await creerInvitation({ status: 'idle' }, fd({ courriel: 'nouvelle@example.invalid' }));
    expect(r).toEqual({ status: 'error', message: 'L’invitation n’a pas pu être créée. Réessayez.' });
  });

  it('crée l’invitation : seule l’empreinte du jeton est stockée, le lien est renvoyé une fois', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ko-liggey.example');
    const { insert } = adminAvec();
    const r = await creerInvitation({ status: 'idle' }, fd({ courriel: 'nouvelle@example.invalid' }));

    expect(r.status).toBe('created');
    if (r.status !== 'created') return;
    const jeton = r.link.slice('https://ko-liggey.example/invitation/'.length);
    expect(jeton).not.toBe('');

    const ligne = insert.mock.calls[0][0] as Record<string, string>;
    expect(ligne).toMatchObject({ courriel: 'nouvelle@example.invalid', token_hash: hashToken(jeton), created_by: 'membre' });
    expect(JSON.stringify(ligne)).not.toContain(jeton);

    const dans14Jours = Date.parse(ligne.expires_at);
    const maintenant = Date.now();
    expect(dans14Jours - maintenant).toBeGreaterThan(13 * 24 * 60 * 60 * 1000);
    expect(dans14Jours - maintenant).toBeLessThanOrEqual(14 * 24 * 60 * 60 * 1000);
    expect(r.sent).toBe(false);
  });
});

describe('refuser une demande d’adhésion', () => {
  it('sans invitation liée, seule la demande est supprimée', async () => {
    session({ demandes_adhesion: { data: { invitation_id: null }, error: null } });
    expect(await redirige(refuserAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=refuse');
    expect(ecritures).toEqual(['demandes_adhesion.delete']);
  });

  it('avec une invitation liée, l’invitation part d’abord, puis la demande', async () => {
    session({ demandes_adhesion: { data: { invitation_id: 'i1' }, error: null } });
    expect(await redirige(refuserAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=refuse');
    expect(ecritures).toEqual(['invitations_adhesion.delete', 'demandes_adhesion.delete']);
  });

  it('si la suppression de l’invitation échoue, la demande reste et peut être refusée à nouveau', async () => {
    session({
      demandes_adhesion: { data: { invitation_id: 'i1' }, error: null },
      'invitations_adhesion.delete': { data: null, error: { message: 'panne' } },
    });
    expect(await redirige(refuserAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=erreur');
    expect(ecritures).toEqual(['invitations_adhesion.delete']);
  });

  it('si la suppression de la demande échoue, le message d’erreur est affiché', async () => {
    session({
      demandes_adhesion: { data: { invitation_id: null }, error: null },
      'demandes_adhesion.delete': { data: null, error: { message: 'panne' } },
    });
    expect(await redirige(refuserAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=erreur');
  });

  it('si la lecture échoue, rien n’est supprimé', async () => {
    session({ demandes_adhesion: { data: null, error: { message: 'panne' } } });
    expect(await redirige(refuserAdhesion(fd({ id: 'a1' })))).toBe('/bureau/adhesions?message=erreur');
    expect(ecritures).toEqual([]);
  });

  it('une demande déjà supprimée (double clic) ne provoque pas d’erreur', async () => {
    session({ demandes_adhesion: { data: null, error: null } });
    expect(await redirige(refuserAdhesion(fd({ id: 'deja-supprimee' })))).toBe('/bureau/adhesions?message=refuse');
  });
});
