import { describe, it, expect, beforeEach, vi } from 'vitest';
import { revalidatePath } from 'next/cache';
import { boardSession } from '@/lib/auth';
import { enregistrerPhotoAccueil } from '@/app/bureau/personnalisation/actions';

// Photo d’accueil : l’action vérifie la photo, lit l’ancienne, envoie la nouvelle, écrit la ligne, puis retire
// l’ancien fichier. La session du bureau est un faux client qui note chaque appel dans `journal`, dans l'ordre.

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ boardSession: vi.fn() }));

const PAGE = '/bureau/personnalisation';
const ANCIENNE = 'accueil/ancienne.jpg';

type Reponse = { data?: unknown; error?: { message: string } | null };
interface Entree {
  table: string;
  operation: string;
  valeurs?: unknown;
}

/** Requête chaînable de la table `accueil_photo`. `await` donne la réponse fixée pour sa lecture ou son écriture. */
class Requete {
  private operation = 'select';
  private valeurs: unknown = undefined;

  constructor(
    private readonly table: string,
    private readonly journal: Entree[],
    private readonly reponse: (operation: string) => Reponse,
  ) {}
  select() {
    return this;
  }
  eq() {
    return this;
  }
  maybeSingle() {
    return this;
  }
  upsert(valeurs: unknown) {
    this.operation = 'upsert';
    this.valeurs = valeurs;
    return this;
  }
  then(resolve: (value: Reponse) => unknown, reject?: (reason: unknown) => unknown) {
    this.journal.push({ table: this.table, operation: this.operation, valeurs: this.valeurs });
    return Promise.resolve(this.reponse(this.operation)).then(resolve, reject);
  }
}

function session(options: { lecture?: Reponse; ecriture?: Reponse; envoi?: Reponse } = {}) {
  const journal: Entree[] = [];
  const upload = vi.fn(async (chemin: string) => {
    journal.push({ table: 'storage', operation: 'upload', valeurs: chemin });
    return options.envoi ?? { data: { path: chemin }, error: null };
  });
  const remove = vi.fn(async (chemins: string[]) => {
    journal.push({ table: 'storage', operation: 'remove', valeurs: chemins });
    return { data: null, error: null };
  });
  const client = {
    from: vi.fn(
      (table: string) =>
        new Requete(table, journal, (operation) =>
          (operation === 'select' ? options.lecture : options.ecriture) ?? { data: null, error: null },
        ),
    ),
    storage: { from: vi.fn(() => ({ upload, remove })) },
  };
  vi.mocked(boardSession).mockResolvedValue({ supabase: client, userId: 'membre' } as never);
  return { journal, upload, remove };
}

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

function fichier(octets: number[] | string, nom = 'accueil.jpg', type = 'image/jpeg', taille?: number): File {
  if (taille !== undefined) return new File([new Uint8Array(taille)], nom, { type });
  const contenu = typeof octets === 'string' ? new TextEncoder().encode(octets) : new Uint8Array(octets);
  return new File([contenu], nom, { type });
}

function envoi(photo: File | null, texte: string): FormData {
  const form = new FormData();
  if (photo) form.append('photo', photo);
  form.append('texte_alternatif', texte);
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

describe('enregistrer la photo d’accueil : contrôles avant toute écriture', () => {
  it('refuse un envoi sans photo, sans rien lire ni écrire', async () => {
    const { journal } = session();
    expect(await redirige(enregistrerPhotoAccueil(envoi(null, 'Les membres réunis')))).toBe(`${PAGE}?message=photo_aucune`);
    expect(journal).toEqual([]);
  });

  it('refuse un fichier qui n’est pas une image, même déclaré comme image', async () => {
    const { journal } = session();
    const svg = fichier('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'logo.svg', 'image/jpeg');
    expect(await redirige(enregistrerPhotoAccueil(envoi(svg, 'Logo')))).toBe(`${PAGE}?message=photo_format`);
    expect(journal).toEqual([]);
  });

  it('refuse une photo de plus de 5 Mo', async () => {
    const { journal } = session();
    const trop = fichier([], 'grande.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1);
    expect(await redirige(enregistrerPhotoAccueil(envoi(trop, 'Grande')))).toBe(`${PAGE}?message=photo_taille`);
    expect(journal).toEqual([]);
  });

  it('exige un texte alternatif : une photo d’accueil sans description n’est pas enregistrée', async () => {
    const { journal } = session();
    expect(await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), '   ')))).toBe(`${PAGE}?message=accueil_alt`);
    expect(journal).toEqual([]);
  });

  it('refuse un texte alternatif de plus de 300 caractères', async () => {
    const { journal } = session();
    expect(await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), 'a'.repeat(301))))).toBe(`${PAGE}?message=photo_alt`);
    expect(journal).toEqual([]);
  });
});

describe('enregistrer la photo d’accueil : écriture', () => {
  it('envoie la nouvelle photo, enregistre sa ligne, puis retire l’ancien fichier', async () => {
    const { journal, upload, remove } = session({ lecture: { data: { chemin: ANCIENNE }, error: null } });

    expect(await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), 'Les membres réunis')))).toBe(
      `${PAGE}?message=photo_accueil_enregistree`,
    );

    const nouveau = upload.mock.calls[0][0];
    expect(nouveau).toMatch(/^accueil\/[0-9a-f-]{36}\.jpg$/);
    expect(journal.map((e) => `${e.table}.${e.operation}`)).toEqual([
      'accueil_photo.select',
      'storage.upload',
      'accueil_photo.upsert',
      'storage.remove',
    ]);
    expect(journal[2].valeurs).toEqual({ id: 1, chemin: nouveau, texte_alternatif: 'Les membres réunis' });
    expect(remove).toHaveBeenCalledWith([ANCIENNE]);
    expect(revalidatePath).toHaveBeenCalledWith('/');
  });

  it('enregistre un PNG avec l’extension png, selon le format réel', async () => {
    const { upload } = session();
    await redirige(enregistrerPhotoAccueil(envoi(fichier(PNG, 'accueil.png', 'image/png'), 'Photo')));
    expect(upload.mock.calls[0][0]).toMatch(/\.png$/);
  });

  it('au premier enregistrement, il n’y a aucun ancien fichier à retirer', async () => {
    const { remove } = session();
    await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), 'Photo')));
    expect(remove).not.toHaveBeenCalled();
  });

  it('si l’envoi du fichier échoue, la ligne n’est pas écrite et l’ancienne photo reste', async () => {
    const { journal, remove } = session({
      lecture: { data: { chemin: ANCIENNE }, error: null },
      envoi: { data: null, error: { message: 'storage unavailable' } },
    });
    expect(await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), 'Photo')))).toBe(
      `${PAGE}?message=photo_accueil_echec`,
    );
    expect(journal.map((e) => `${e.table}.${e.operation}`)).toEqual(['accueil_photo.select', 'storage.upload']);
    expect(remove).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('si l’écriture de la ligne échoue, le nouveau fichier est retiré et l’ancienne photo reste', async () => {
    const { journal, upload, remove } = session({
      lecture: { data: { chemin: ANCIENNE }, error: null },
      ecriture: { data: null, error: { message: 'new row violates row-level security policy' } },
    });
    expect(await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), 'Photo')))).toBe(
      `${PAGE}?message=photo_accueil_echec`,
    );
    const nouveau = upload.mock.calls[0][0];
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith([nouveau]);
    expect(journal.some((e) => e.valeurs === ANCIENNE)).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('si la migration 0014 n’est pas appliquée, le message le dit et rien n’est envoyé', async () => {
    const { journal, upload } = session({
      lecture: { data: null, error: { message: "Could not find the table 'public.accueil_photo' in the schema cache" } },
    });
    expect(await redirige(enregistrerPhotoAccueil(envoi(fichier(JPEG), 'Photo')))).toBe(`${PAGE}?message=migration_accueil`);
    expect(upload).not.toHaveBeenCalled();
    expect(journal.map((e) => e.operation)).toEqual(['select']);
  });
});
