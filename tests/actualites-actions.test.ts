import { describe, it, expect, beforeEach, vi } from 'vitest';
import { revalidatePath } from 'next/cache';
import { boardSession } from '@/lib/auth';
import {
  ajouterPhotos,
  createAnnonce,
  modifierAnnonce,
  modifierDescriptionPhoto,
  setPublication,
  supprimerAnnonce,
  supprimerPhoto,
} from '@/app/bureau/annonces/actions';

// Actions des publications et des photos. La session du bureau est un faux client : chaque lecture,
// écriture et appel au stockage est noté dans `journal`, dans l'ordre où il a lieu.

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ boardSession: vi.fn() }));

type Reponse = { data?: unknown; error?: { message: string; code?: string } | null };
interface Entree {
  table: string;
  operation: string;
  valeurs?: unknown;
  filtres: [string, unknown][];
}

/** Requête chaînable. `await` donne la réponse fixée pour `table.operation` (ou `table`). */
class Requete {
  private operation = 'select';
  private valeurs: unknown = undefined;
  private filtres: [string, unknown][] = [];

  constructor(
    private readonly table: string,
    private readonly reponses: Record<string, Reponse>,
    private readonly journal: Entree[],
  ) {}
  select() {
    return this;
  }
  order() {
    return this;
  }
  eq(colonne: string, valeur: unknown) {
    this.filtres.push([colonne, valeur]);
    return this;
  }
  insert(valeurs: unknown) {
    this.operation = 'insert';
    this.valeurs = valeurs;
    return this;
  }
  update(valeurs: unknown) {
    this.operation = 'update';
    this.valeurs = valeurs;
    return this;
  }
  delete() {
    this.operation = 'delete';
    return this;
  }
  single() {
    return this;
  }
  then(resolve: (value: Reponse) => unknown, reject?: (reason: unknown) => unknown) {
    this.journal.push({ table: this.table, operation: this.operation, valeurs: this.valeurs, filtres: this.filtres });
    const reponse = this.reponses[`${this.table}.${this.operation}`] ?? this.reponses[this.table] ?? { data: null, error: null };
    return Promise.resolve(reponse).then(resolve, reject);
  }
}

/**
 * Session du bureau : réponses par table (`annonce_photos.select`) et réponses du stockage. Une liste de réponses
 * de stockage répond appel par appel, dans l'ordre.
 */
function session(
  reponses: Record<string, Reponse> = {},
  stockage: { remove?: Reponse | Reponse[]; upload?: Reponse | Reponse[] } = {},
) {
  const journal: Entree[] = [];
  let appelsRemove = 0;
  let appelsUpload = 0;
  const reponse = (fixee: Reponse | Reponse[] | undefined, rang: number): Reponse | undefined =>
    Array.isArray(fixee) ? fixee[rang] : fixee;
  const remove = vi.fn(async (chemins: string[]) => {
    journal.push({ table: 'storage', operation: 'remove', valeurs: chemins, filtres: [] });
    return reponse(stockage.remove, appelsRemove++) ?? { data: null, error: null };
  });
  const upload = vi.fn(async (chemin: string, _fichier: unknown, _options: unknown) => {
    journal.push({ table: 'storage', operation: 'upload', valeurs: { chemin, options: _options }, filtres: [] });
    return reponse(stockage.upload, appelsUpload++) ?? { data: { path: chemin }, error: null };
  });
  const client = {
    from: vi.fn((table: string) => new Requete(table, reponses, journal)),
    storage: { from: vi.fn((_bucket: string) => ({ remove, upload })) },
    rpc: vi.fn(),
  };
  vi.mocked(boardSession).mockResolvedValue({ supabase: client, userId: 'membre' } as never);
  return { client, journal, remove, upload };
}

/** Date d’actualité par défaut des formulaires de test : sauf précision, un formulaire est complet. */
const DATE_TEST = '2026-12-11';

function fd(entrees: Record<string, string>): FormData {
  const form = new FormData();
  for (const [cle, valeur] of Object.entries({ date_actualite: DATE_TEST, ...entrees })) form.append(cle, valeur);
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

describe('créer une publication', () => {
  it('refuse une catégorie inconnue, sans rien insérer', async () => {
    const { journal } = session();
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'sport' })))).toBe(
      '/bureau/annonces?message=categorie',
    );
    expect(journal).toEqual([]);
  });

  it('enregistre la catégorie choisie', async () => {
    const { journal } = session();
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'activite' })))).toBe(
      '/bureau/annonces?message=cree',
    );
    expect(journal).toEqual([
      expect.objectContaining({ table: 'annonces', operation: 'insert', valeurs: expect.objectContaining({ categorie: 'activite' }) }),
    ]);
  });

  it('enregistre la date d’actualité saisie, distincte de la date de publication', async () => {
    const { journal } = session();
    await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'annonce', date_actualite: '2026-11-30' })));
    expect(journal[0]).toMatchObject({ operation: 'insert', valeurs: { date_actualite: '2026-11-30' } });
    expect(journal[0].valeurs).not.toHaveProperty('publiee_le');
  });

  it('refuse une date d’actualité vide ou impossible, sans rien insérer', async () => {
    const { journal } = session();
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'annonce', date_actualite: '' })))).toBe(
      '/bureau/annonces?message=date_actualite',
    );
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'annonce', date_actualite: '2027-02-29' })))).toBe(
      '/bureau/annonces?message=date_actualite',
    );
    expect(journal).toEqual([]);
  });
});

describe('modifier une publication', () => {
  it('refuse un titre vide et revient à la page de modification', async () => {
    const { journal } = session();
    expect(await redirige(modifierAnnonce('a1', fd({ titre: '', categorie: 'annonce' })))).toBe(
      '/bureau/annonces/a1?message=titre',
    );
    expect(journal).toEqual([]);
  });

  it('refuse une catégorie inconnue', async () => {
    const { journal } = session();
    expect(await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'sport' })))).toBe(
      '/bureau/annonces/a1?message=categorie',
    );
    expect(journal).toEqual([]);
  });

  it('enregistre le titre, le texte, la catégorie et la publication', async () => {
    const { journal } = session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    expect(
      await redirige(modifierAnnonce('a1', fd({ titre: 'Stage réalisé', texte: 'Merci', categorie: 'formation_terminee', publiee: 'on' }))),
    ).toBe('/bureau/annonces/a1?message=enregistre');
    expect(journal[0]).toMatchObject({
      table: 'annonces',
      operation: 'update',
      valeurs: { titre: 'Stage réalisé', texte: 'Merci', categorie: 'formation_terminee', publiee: true },
      filtres: [['id', 'a1']],
    });
  });

  it('enregistre une nouvelle date d’actualité et refuse une date impossible sans rien modifier', async () => {
    const { journal } = session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    expect(await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce', date_actualite: '2026-02-14' })))).toBe(
      '/bureau/annonces/a1?message=enregistre',
    );
    expect(journal[0]).toMatchObject({ operation: 'update', valeurs: { date_actualite: '2026-02-14' } });

    const avant = journal.length;
    expect(await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce', date_actualite: '13/02/2026' })))).toBe(
      '/bureau/annonces/a1?message=date_actualite',
    );
    expect(journal.length).toBe(avant);
  });

  it('signale une publication introuvable, sans prétendre l’avoir modifiée', async () => {
    session({ 'annonces.update': { data: [], error: null } });
    expect(await redirige(modifierAnnonce('absente', fd({ titre: 'Titre', categorie: 'annonce' })))).toBe(
      '/bureau/annonces?message=introuvable',
    );
  });
});

describe('supprimer une publication', () => {
  it('lit les chemins des photos, supprime la publication, puis retire les fichiers', async () => {
    const { journal } = session({
      'annonce_photos.select': { data: [{ chemin: 'a1/x.jpg' }, { chemin: 'a1/y.png' }], error: null },
      'annonces.delete': { data: null, error: null },
    });
    expect(await redirige(supprimerAnnonce(fd({ id: 'a1' })))).toBe('/bureau/annonces?message=supprime');
    expect(journal.map((e) => `${e.table}.${e.operation}`)).toEqual([
      'annonce_photos.select',
      'annonces.delete',
      'storage.remove',
    ]);
    expect(journal[2].valeurs).toEqual(['a1/x.jpg', 'a1/y.png']);
  });

  it('sans photo, n’appelle pas le stockage', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    await redirige(supprimerAnnonce(fd({ id: 'a1' })));
    expect(journal.some((e) => e.table === 'storage')).toBe(false);
  });

  it('si la liste des photos ne peut pas être lue, ne supprime rien', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: null, error: { message: 'panne' } } });
    expect(await redirige(supprimerAnnonce(fd({ id: 'a1' })))).toBe('/bureau/annonces?message=erreur');
    expect(journal.some((e) => e.operation === 'delete')).toBe(false);
  });

  it('rafraîchit les pages publiques des actualités, pour qu’elles ne montrent plus la publication', async () => {
    session({ 'annonce_photos.select': { data: [], error: null }, 'annonces.delete': { data: null, error: null } });
    await redirige(supprimerAnnonce(fd({ id: 'a1' })));
    expect(revalidatePath).toHaveBeenCalledWith('/annonces', 'layout');
    expect(revalidatePath).toHaveBeenCalledWith('/');
  });

  it('si des fichiers ne peuvent pas être effacés, le dit au lieu d’annoncer une suppression complète', async () => {
    const { journal } = session(
      { 'annonce_photos.select': { data: [{ chemin: 'a1/x.jpg' }], error: null }, 'annonces.delete': { data: null, error: null } },
      { remove: [{ data: null, error: { message: 'panne' } }, { data: null, error: { message: 'panne' } }] },
    );
    expect(await redirige(supprimerAnnonce(fd({ id: 'a1' })))).toBe('/bureau/annonces?message=supprime_fichiers_restants');
    expect(journal.filter((e) => e.operation === 'remove')).toHaveLength(2);
  });
});

const ANNONCE = '11111111-1111-4111-8111-111111111111';
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

function fichier(octets: number[] | string, nom = 'photo.jpg', type = 'image/jpeg', taille?: number): File {
  const contenu = typeof octets === 'string' ? new TextEncoder().encode(octets) : new Uint8Array(octets);
  if (taille !== undefined) return new File([new Uint8Array(taille)], nom, { type });
  return new File([contenu], nom, { type });
}

function envoi(fichiers: File[], textes: string[], legendes: string[] = textes.map(() => '')): FormData {
  const form = new FormData();
  for (const f of fichiers) form.append('photos', f);
  for (const t of textes) form.append('alt', t);
  for (const l of legendes) form.append('legende', l);
  return form;
}

/** Chemins envoyés au stockage, dans l'ordre des appels `upload`. */
function cheminsEnvoyes(journal: Entree[]): string[] {
  return journal.filter((e) => e.operation === 'upload').map((e) => (e.valeurs as { chemin: string }).chemin);
}

describe('ajouter des photos à une publication', () => {
  it('refuse un envoi sans fichier', async () => {
    const { journal } = session();
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([], [])))).toBe(`/bureau/annonces/${ANNONCE}?message=photo_aucune`);
    expect(journal).toEqual([]);
  });

  it('refuse plus de quatre photos par envoi, sans rien envoyer', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    const cinq = Array.from({ length: 5 }, (_, i) => fichier(JPEG, `p${i}.jpg`));
    expect(await redirige(ajouterPhotos(ANNONCE, envoi(cinq, ['a', 'b', 'c', 'd', 'e'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_trop_nombreuses`,
    );
    expect(journal).toEqual([]);
  });

  it('refuse un fichier qui n’est pas une image, même déclaré comme image', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    const svg = fichier('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'logo.svg', 'image/jpeg');
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([svg], ['Logo'])))).toBe(`/bureau/annonces/${ANNONCE}?message=photo_format`);
    expect(journal.some((e) => e.operation === 'upload')).toBe(false);
  });

  it('refuse une photo de plus de 5 Mo', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    const trop = fichier([], 'grande.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1);
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([trop], ['Grande'])))).toBe(`/bureau/annonces/${ANNONCE}?message=photo_taille`);
    expect(journal).toEqual([]);
  });

  it('accepte une photo sans texte alternatif ni légende, et les enregistre absentes (null)', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG)], [' ']))))
      .toBe(`/bureau/annonces/${ANNONCE}?message=photos_ajoutees`);
    expect(journal[2].valeurs).toEqual([{ annonce_id: ANNONCE, chemin: expect.any(String), texte_alternatif: null, legende: null }]);
  });

  it('refuse un texte alternatif de plus de 300 caractères, sans rien envoyer', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG)], ['a'.repeat(301)])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_alt`,
    );
    expect(journal).toEqual([]);
  });

  it('refuse une légende de plus de 200 caractères, sans rien envoyer', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG)], [''], ['l'.repeat(201)])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_legende`,
    );
    expect(journal).toEqual([]);
  });

  it('refuse un envoi qui ferait dépasser huit photos à la publication', async () => {
    const huit = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}` }));
    const { journal } = session({ 'annonce_photos.select': { data: huit, error: null } });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG)], ['Une de plus'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_limite`,
    );
    expect(journal.some((e) => e.operation === 'upload')).toBe(false);
  });

  it('range un PNG déclaré en JPEG avec son vrai format, pour le fichier et le type transmis', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(PNG, 'x.jpg', 'image/jpeg')], ['Un dessin'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photos_ajoutees`,
    );
    const envoye = journal.find((e) => e.operation === 'upload');
    expect(envoye?.valeurs).toEqual({
      chemin: expect.stringMatching(new RegExp(`^${ANNONCE}/[0-9a-f-]{36}\\.png$`)),
      options: expect.objectContaining({ contentType: 'image/png', upsert: false }),
    });
  });

  it('envoie toutes les photos, puis enregistre leurs lignes en une seule insertion, avec leur texte alternatif', async () => {
    const { journal } = session({ 'annonce_photos.select': { data: [], error: null } });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG, 'a.jpg'), fichier(PNG, 'b.png', 'image/png')], ['Le groupe', 'La salle'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photos_ajoutees`,
    );
    expect(journal.map((e) => `${e.table}.${e.operation}`)).toEqual([
      'annonce_photos.select',
      'storage.upload',
      'storage.upload',
      'annonce_photos.insert',
    ]);
    expect(journal[3].valeurs).toEqual([
      { annonce_id: ANNONCE, chemin: expect.stringMatching(/\.jpg$/), texte_alternatif: 'Le groupe', legende: null },
      { annonce_id: ANNONCE, chemin: expect.stringMatching(/\.png$/), texte_alternatif: 'La salle', legende: null },
    ]);
  });

  it('si l’envoi d’une photo échoue, retire celles déjà envoyées et n’enregistre rien', async () => {
    const { journal } = session(
      { 'annonce_photos.select': { data: [], error: null } },
      { upload: [{ data: { path: 'premiere' }, error: null }, { data: null, error: { message: 'panne' } }] },
    );
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG, 'a.jpg'), fichier(PNG, 'b.png', 'image/png')], ['Le groupe', 'La salle'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photos_non_ajoutees`,
    );
    expect(journal.some((e) => e.operation === 'insert')).toBe(false);
    expect(journal.filter((e) => e.operation === 'remove').map((e) => e.valeurs)).toEqual([[cheminsEnvoyes(journal)[0]]]);
  });

  it('si l’enregistrement échoue, retire tous les fichiers de l’envoi en un seul appel', async () => {
    const { journal } = session({
      'annonce_photos.select': { data: [], error: null },
      'annonce_photos.insert': { data: null, error: { message: 'panne' } },
    });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG, 'a.jpg'), fichier(PNG, 'b.png', 'image/png')], ['Le groupe', 'La salle'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photos_non_ajoutees`,
    );
    expect(journal.filter((e) => e.operation === 'remove').map((e) => e.valeurs)).toEqual([cheminsEnvoyes(journal)]);
  });

  it('si la base refuse un neuvième rang détecté à l’enregistrement, le dit clairement et retire les fichiers', async () => {
    const { journal } = session({
      'annonce_photos.select': { data: [], error: null },
      'annonce_photos.insert': { data: null, error: { message: 'trop de photos pour une publication', code: '23514' } },
    });
    expect(await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG)], ['Une photo'])))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_limite`,
    );
    expect(journal.filter((e) => e.operation === 'remove')).toHaveLength(1);
  });
});

describe('retirer une photo ou modifier son texte alternatif', () => {
  it('signale une photo introuvable, sans toucher au stockage', async () => {
    const { journal } = session({ 'annonce_photos.delete': { data: [], error: null } });
    expect(await redirige(supprimerPhoto(fd({ annonceId: ANNONCE, id: 'absente' })))).toBe(
      `/bureau/annonces/${ANNONCE}?message=introuvable`,
    );
    expect(journal.some((e) => e.table === 'storage')).toBe(false);
  });

  it('retire le fichier dont le chemin est lu en base, pas celui du formulaire', async () => {
    const { journal } = session({ 'annonce_photos.delete': { data: [{ chemin: `${ANNONCE}/vrai.jpg` }], error: null } });
    expect(await redirige(supprimerPhoto(fd({ annonceId: ANNONCE, id: 'p1', chemin: 'autre/faux.jpg' })))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_supprimee`,
    );
    expect(journal.find((e) => e.operation === 'remove')?.valeurs).toEqual([`${ANNONCE}/vrai.jpg`]);
    expect(journal.find((e) => e.operation === 'delete')?.filtres).toEqual([
      ['id', 'p1'],
      ['annonce_id', ANNONCE],
    ]);
  });

  it('réessaie une fois si le fichier ne peut pas être effacé', async () => {
    const { journal } = session(
      { 'annonce_photos.delete': { data: [{ chemin: `${ANNONCE}/vrai.jpg` }], error: null } },
      { remove: [{ data: null, error: { message: 'panne' } }, { data: null, error: null }] },
    );
    expect(await redirige(supprimerPhoto(fd({ annonceId: ANNONCE, id: 'p1' })))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_supprimee`,
    );
    expect(journal.filter((e) => e.operation === 'remove')).toHaveLength(2);
  });

  it('si le fichier reste en stockage après deux essais, le dit : la photo n’est plus sur le site', async () => {
    session(
      { 'annonce_photos.delete': { data: [{ chemin: `${ANNONCE}/vrai.jpg` }], error: null } },
      { remove: [{ data: null, error: { message: 'panne' } }, { data: null, error: { message: 'panne' } }] },
    );
    expect(await redirige(supprimerPhoto(fd({ annonceId: ANNONCE, id: 'p1' })))).toBe(
      `/bureau/annonces/${ANNONCE}?message=photo_supprimee_fichier_restant`,
    );
  });

  it('refuse un texte alternatif de plus de 300 caractères, sans modifier la photo', async () => {
    const { journal } = session();
    expect(
      await redirige(modifierDescriptionPhoto(fd({ annonceId: ANNONCE, id: 'p1', texte_alternatif: 'a'.repeat(301) }))),
    ).toBe(`/bureau/annonces/${ANNONCE}?message=photo_alt`);
    expect(journal).toEqual([]);
  });

  it('efface le texte alternatif et la légende quand les champs sont vides', async () => {
    const { journal } = session({ 'annonce_photos.update': { data: [{ id: 'p1' }], error: null } });
    expect(
      await redirige(modifierDescriptionPhoto(fd({ annonceId: ANNONCE, id: 'p1', texte_alternatif: '  ', legende: '' }))),
    ).toBe(`/bureau/annonces/${ANNONCE}?message=description_enregistree`);
    expect(journal[0]).toMatchObject({
      table: 'annonce_photos',
      operation: 'update',
      valeurs: { texte_alternatif: null, legende: null },
    });
  });

  it('enregistre le nouveau texte alternatif et la légende', async () => {
    const { journal } = session({ 'annonce_photos.update': { data: [{ id: 'p1' }], error: null } });
    expect(
      await redirige(
        modifierDescriptionPhoto(fd({ annonceId: ANNONCE, id: 'p1', texte_alternatif: 'Le départ', legende: 'Dimanche matin' })),
      ),
    ).toBe(`/bureau/annonces/${ANNONCE}?message=description_enregistree`);
    expect(journal[0]).toMatchObject({
      table: 'annonce_photos',
      operation: 'update',
      valeurs: { texte_alternatif: 'Le départ', legende: 'Dimanche matin' },
    });
  });
});

describe('lien vers la vidéo d’une publication (réseau social)', () => {
  const LIEN = 'https://www.instagram.com/reel/ABC123/';

  it('à la création, enregistre le lien sous sa forme normalisée', async () => {
    const { journal } = session();
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'activite', lien_video: `  ${LIEN}  ` })))).toBe(
      '/bureau/annonces?message=cree',
    );
    expect(journal[0]).toMatchObject({ operation: 'insert', valeurs: { lien_video: LIEN } });
  });

  it('à la création, sans lien, enregistre une absence de lien (null), jamais une chaîne vide', async () => {
    const { journal } = session();
    await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'activite', lien_video: '' })));
    expect(journal[0].valeurs).toMatchObject({ lien_video: null });
  });

  it('à la création, refuse un lien YouTube ou http, sans rien insérer', async () => {
    const { journal } = session();
    for (const refuse of ['https://youtu.be/dQw4w9WgXcQ', 'http://www.instagram.com/p/ABC/']) {
      expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'activite', lien_video: refuse })))).toBe(
        '/bureau/annonces?message=lien_video',
      );
    }
    expect(journal).toEqual([]);
  });

  it('à la modification, enregistre un nouveau lien, puis le retire quand le champ est vide', async () => {
    const { journal } = session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    expect(await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce', lien_video: LIEN })))).toBe(
      '/bureau/annonces/a1?message=enregistre',
    );
    expect(journal[0]).toMatchObject({ operation: 'update', valeurs: { lien_video: LIEN } });

    await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce', lien_video: '  ' })));
    expect(journal[1]).toMatchObject({ operation: 'update', valeurs: { lien_video: null } });
  });

  it('à la modification, un lien refusé ne touche pas à la publication : l’ancien lien reste en place', async () => {
    const { journal } = session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    expect(
      await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce', lien_video: 'https://exemple.org' }))),
    ).toBe('/bureau/annonces/a1?message=lien_video');
    expect(journal).toEqual([]);
  });

  it('si la base n’a pas encore la colonne (migration 0013), le dit et ne prétend rien avoir enregistré', async () => {
    const message = "Could not find the 'lien_video' column of 'annonces' in the schema cache";
    session({ 'annonces.insert': { data: null, error: { message, code: 'PGRST204' } } });
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'activite', lien_video: LIEN })))).toBe(
      '/bureau/annonces?message=migration_video',
    );
    session({ 'annonces.update': { data: null, error: { message, code: 'PGRST204' } } });
    expect(await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce', lien_video: LIEN })))).toBe(
      '/bureau/annonces/a1?message=migration_video',
    );
  });
});

describe('catégorie « Autre réalisation » : précision obligatoire côté serveur', () => {
  it('sans précision, refuse la création sans rien insérer', async () => {
    const { journal } = session();
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'autre', categorie_precision: '   ' })))).toBe(
      '/bureau/annonces?message=categorie_precision',
    );
    expect(journal).toEqual([]);
  });

  it('avec une précision, l’enregistre sans espaces autour', async () => {
    const { journal } = session();
    expect(await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'autre', categorie_precision: ' Démonstration ' })))).toBe(
      '/bureau/annonces?message=cree',
    );
    expect(journal[0].valeurs).toMatchObject({ categorie: 'autre', categorie_precision: 'Démonstration' });
  });

  it('pour une autre catégorie, n’enregistre jamais de précision, même si le formulaire en envoie une', async () => {
    const { journal } = session();
    await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'activite', categorie_precision: 'Reste du formulaire' })));
    expect(journal[0].valeurs).toMatchObject({ categorie: 'activite', categorie_precision: null });
  });

  it('refuse une précision de plus de 80 caractères à la modification, sans rien modifier', async () => {
    const { journal } = session();
    expect(await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'autre', categorie_precision: 'a'.repeat(81) })))).toBe(
      '/bureau/annonces/a1?message=categorie_precision',
    );
    expect(journal).toEqual([]);
  });

  it('à la modification, enregistre la précision de « Autre réalisation »', async () => {
    const { journal } = session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'autre', categorie_precision: 'Atelier', publiee: 'on' })));
    expect(journal[0].valeurs).toMatchObject({ categorie: 'autre', categorie_precision: 'Atelier' });
  });
});

describe('rafraîchissement des pages publiques des actualités', () => {
  function rafraichies() {
    expect(revalidatePath).toHaveBeenCalledWith('/annonces', 'layout');
    expect(revalidatePath).toHaveBeenCalledWith('/');
  }

  it('après une création, rafraîchit l’accueil et la rubrique', async () => {
    session();
    await redirige(createAnnonce(fd({ titre: 'Journée', categorie: 'annonce' })));
    rafraichies();
  });

  it('après une modification, rafraîchit l’accueil et la rubrique', async () => {
    session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    await redirige(modifierAnnonce('a1', fd({ titre: 'Titre', categorie: 'annonce' })));
    rafraichies();
  });

  it('après une publication ou une dépublication, rafraîchit l’accueil et la rubrique', async () => {
    session({ 'annonces.update': { data: [{ id: 'a1' }], error: null } });
    expect(await redirige(setPublication(fd({ id: 'a1', publiee: 'false' })))).toBe('/bureau/annonces?message=enregistre');
    rafraichies();
  });

  it('une publication introuvable ne rafraîchit rien : rien n’a changé', async () => {
    session({ 'annonces.update': { data: [], error: null } });
    await redirige(setPublication(fd({ id: 'absente', publiee: 'true' })));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('après l’ajout d’une photo, rafraîchit l’accueil et la rubrique', async () => {
    session({ 'annonce_photos.select': { data: [], error: null } });
    await redirige(ajouterPhotos(ANNONCE, envoi([fichier(JPEG)], ['Une photo'])));
    rafraichies();
  });

  it('après le retrait d’une photo, rafraîchit l’accueil et la rubrique', async () => {
    session({ 'annonce_photos.delete': { data: [{ chemin: `${ANNONCE}/vrai.jpg` }], error: null } });
    await redirige(supprimerPhoto(fd({ annonceId: ANNONCE, id: 'p1' })));
    rafraichies();
  });

  it('après une nouvelle description de photo, rafraîchit l’accueil et la rubrique', async () => {
    session({ 'annonce_photos.update': { data: [{ id: 'p1' }], error: null } });
    await redirige(modifierDescriptionPhoto(fd({ annonceId: ANNONCE, id: 'p1', texte_alternatif: 'Le départ' })));
    rafraichies();
  });
});
