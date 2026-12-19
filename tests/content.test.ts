import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getAccueilAnnonces,
  getActualites,
  getAnnonce,
  getFormation,
  formatPrix,
  getPhotosAnnonce,
  getPublishedFormations,
} from '@/lib/content';

const saved = { ...process.env };

function configurerSupabase() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://projet-de-test.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'cle-de-test-inoffensive';
}

function reponseJson(corps: unknown, status = 200) {
  return new Response(JSON.stringify(corps), { status, headers: { 'content-type': 'application/json' } });
}

/** Réponse PostgREST : `[]` avec un code 200 quand `maybeSingle()` ne trouve aucune ligne. */
function reponseVide() {
  return reponseJson([]);
}

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
});

afterEach(() => {
  process.env = { ...saved };
  vi.unstubAllGlobals();
});

describe('lectures publiques sans Supabase configuré', () => {
  it('renvoie not_configured sans lever d’exception', async () => {
    await expect(getActualites()).resolves.toEqual({ ok: false, reason: 'not_configured' });
  });

  it('renvoie not_configured pour une formation', async () => {
    await expect(getFormation('stage-test')).resolves.toEqual({ ok: false, reason: 'not_configured' });
  });
});

describe('lectures publiques avec Supabase injoignable', () => {
  it('renvoie unavailable au lieu de lever une erreur', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('fetch failed');
    }));
    await expect(getActualites()).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});

// Une ligne absente (page 404) n'est pas une panne : seule une erreur de connexion ou de serveur donne « indisponible ».
describe('ligne absente ou panne : deux cas distincts', () => {
  it('une annonce inexistante renvoie ok avec data null, pour une page 404', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => reponseVide()));
    await expect(getAnnonce('absente')).resolves.toEqual({ ok: true, data: null });
  });

  it('une formation inexistante renvoie ok avec data null, pour une page 404', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => reponseVide()));
    await expect(getFormation('absente')).resolves.toEqual({ ok: true, data: null });
  });

  it('une annonce demandée pendant une coupure renvoie unavailable, jamais data null', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('fetch failed');
    }));
    await expect(getAnnonce('une-annonce')).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('une formation demandée quand le serveur répond 500 renvoie unavailable, jamais data null', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify({ message: 'panne' }), { status: 500, headers: { 'content-type': 'application/json' } }),
    ));
    await expect(getFormation('un-stage')).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('catégorie d’une publication', () => {
  it('la lecture d’une publication demande sa catégorie', async () => {
    configurerSupabase();
    const fetchMock = vi.fn<typeof fetch>(async () => reponseVide());
    vi.stubGlobal('fetch', fetchMock);
    await getAnnonce('une-annonce');
    expect(String(fetchMock.mock.calls[0][0])).toContain('categorie');
  });
});

describe('visibilité d’une publication', () => {
  it('la page publique ne lit qu’une publication publiée, même si la RLS était relâchée', async () => {
    configurerSupabase();
    const fetchMock = vi.fn<typeof fetch>(async () => reponseVide());
    vi.stubGlobal('fetch', fetchMock);
    await getAnnonce('un-brouillon');
    const demande = new URL(String(fetchMock.mock.calls[0][0]));
    expect(demande.searchParams.get('publiee')).toBe('eq.true');
  });
});

describe('photos d’une publication', () => {
  const idAnnonce = '11111111-1111-4111-8111-111111111111';

  /** Table `annonce_photos` pour les lectures PostgREST, signature d'URL pour le Storage. */
  function fetchPhotos({ photos = [], signature }: { photos?: unknown[]; signature?: Response }) {
    return vi.fn<typeof fetch>(async (input) => {
      if (String(input).includes('/storage/v1/object/sign/')) {
        return (
          signature ??
          reponseJson([
            { path: `${idAnnonce}/a.jpg`, signedURL: `/object/sign/actualites/${idAnnonce}/a.jpg?token=t1`, error: null },
          ])
        );
      }
      return reponseJson(photos);
    });
  }

  it('sans Supabase configuré, renvoie not_configured', async () => {
    await expect(getPhotosAnnonce(idAnnonce)).resolves.toEqual({ ok: false, reason: 'not_configured' });
  });

  it('une publication sans photo renvoie une liste vide, sans demander de signature', async () => {
    configurerSupabase();
    const fetchMock = fetchPhotos({ photos: [] });
    vi.stubGlobal('fetch', fetchMock);
    await expect(getPhotosAnnonce(idAnnonce)).resolves.toEqual({ ok: true, data: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('renvoie l’URL signée, le texte alternatif et la légende de chaque photo, dans l’ordre', async () => {
    configurerSupabase();
    vi.stubGlobal(
      'fetch',
      fetchPhotos({
        photos: [
          { chemin: `${idAnnonce}/a.jpg`, texte_alternatif: 'Groupe pendant un atelier', legende: 'Atelier de janvier' },
        ],
      }),
    );
    await expect(getPhotosAnnonce(idAnnonce)).resolves.toEqual({
      ok: true,
      data: [
        {
          url: expect.stringContaining('token=t1'),
          texteAlternatif: 'Groupe pendant un atelier',
          legende: 'Atelier de janvier',
        },
      ],
    });
  });

  it('une photo sans texte alternatif ni légende garde ces champs à null', async () => {
    configurerSupabase();
    vi.stubGlobal(
      'fetch',
      fetchPhotos({ photos: [{ chemin: `${idAnnonce}/a.jpg`, texte_alternatif: null, legende: null }] }),
    );
    await expect(getPhotosAnnonce(idAnnonce)).resolves.toEqual({
      ok: true,
      data: [{ url: expect.stringContaining('token=t1'), texteAlternatif: null, legende: null }],
    });
  });

  it('lit les photos sans cache, pour qu’une publication dépubliée n’en montre plus', async () => {
    configurerSupabase();
    const fetchMock = fetchPhotos({});
    vi.stubGlobal('fetch', fetchMock);
    await getPhotosAnnonce(idAnnonce);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('une coupure pendant la lecture des photos renvoie unavailable', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('fetch failed');
    }));
    await expect(getPhotosAnnonce(idAnnonce)).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('un refus de signature renvoie unavailable, sans liste partielle', async () => {
    configurerSupabase();
    vi.stubGlobal(
      'fetch',
      fetchPhotos({
        photos: [{ chemin: `${idAnnonce}/a.jpg`, texte_alternatif: 'Groupe pendant un atelier' }],
        signature: reponseJson({ message: 'refus' }, 400),
      }),
    );
    await expect(getPhotosAnnonce(idAnnonce)).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('cache des lectures publiques', () => {
  it('une liste publique de formations demande un cache de 60 secondes', async () => {
    configurerSupabase();
    const fetchMock = vi.fn<typeof fetch>(async () => reponseVide());
    vi.stubGlobal('fetch', fetchMock);
    await getPublishedFormations();
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { revalidate: 60 } });
  });

  it('la rubrique des actualités lit sans cache, comme l’accueil', async () => {
    configurerSupabase();
    const fetchMock = vi.fn<typeof fetch>(async () => reponseVide());
    vi.stubGlobal('fetch', fetchMock);
    await getActualites();
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('une décision d’inscription lit la base sans cache', async () => {
    configurerSupabase();
    const fetchMock = vi.fn<typeof fetch>(async () => reponseVide());
    vi.stubGlobal('fetch', fetchMock);
    await getFormation('un-stage', { fresh: true });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });
});

describe('ordre des publications', () => {
  it('la liste publique suit la date d’actualité, la plus récente d’abord, puis la publication', async () => {
    configurerSupabase();
    const fetchMock = vi.fn<typeof fetch>(async () => reponseVide());
    vi.stubGlobal('fetch', fetchMock);
    await getActualites();
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('order')).toBe('date_actualite.desc,publiee_le.desc.nullslast,created_at.desc');
  });
});

describe('actualités de l’accueil', () => {
  const idA = '11111111-1111-4111-8111-111111111111';
  const idB = '22222222-2222-4222-8222-222222222222';
  const annonceA = {
    id: idA,
    slug: 'demo-a',
    titre: 'DÉMO — A',
    texte: 'Premier paragraphe.\n\nSuite.',
    categorie: 'annonce',
    categorie_precision: null,
    date_actualite: '2026-12-10',
    publiee_le: '2026-12-10T09:00:00Z',
    created_at: '2026-12-01T09:00:00Z',
  };
  const annonceB = {
    ...annonceA,
    id: idB,
    slug: 'demo-b',
    titre: 'DÉMO — B',
    date_actualite: '2026-12-09',
    publiee_le: '2026-12-09T09:00:00Z',
  };

  /** Tables PostgREST (`annonces`, `annonce_photos`) et signature du stockage, chacune selon son adresse. */
  function routeur({
    annonces = [annonceA, annonceB],
    photos = [],
    signature,
  }: {
    annonces?: unknown[];
    photos?: { annonce_id: string; chemin: string; texte_alternatif: string | null; legende: string | null }[];
    signature?: Response;
  }) {
    return vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('/storage/v1/object/sign/')) {
        return (
          signature ??
          reponseJson(
            photos.map((photo) => ({
              path: photo.chemin,
              signedURL: `/object/sign/actualites/${photo.chemin}?token=t-${photo.annonce_id.slice(0, 4)}`,
              error: null,
            })),
          )
        );
      }
      if (url.includes('/rest/v1/annonce_photos')) return reponseJson(photos);
      return reponseJson(annonces);
    });
  }

  it('sans Supabase configuré, renvoie not_configured', async () => {
    await expect(getAccueilAnnonces()).resolves.toEqual({ ok: false, reason: 'not_configured' });
  });

  it('lit sans cache, seulement les publiées, les plus récentes d’abord, trois au plus', async () => {
    configurerSupabase();
    const fetchMock = routeur({});
    vi.stubGlobal('fetch', fetchMock);
    await getAccueilAnnonces();
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('publiee')).toBe('eq.true');
    expect(url.searchParams.get('limit')).toBe('3');
    expect(url.searchParams.get('order')).toBe('date_actualite.desc,publiee_le.desc.nullslast,created_at.desc');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('donne à chaque actualité sa première photo signée, et rien à celles sans photo', async () => {
    configurerSupabase();
    const photos = [
      { annonce_id: idA, chemin: `${idA}/a1.jpg`, texte_alternatif: 'Le groupe', legende: 'Au départ' },
      { annonce_id: idA, chemin: `${idA}/a2.jpg`, texte_alternatif: 'La salle', legende: null },
    ];
    const fetchMock = routeur({ photos });
    vi.stubGlobal('fetch', fetchMock);
    const resultat = await getAccueilAnnonces();
    expect(resultat).toEqual({
      ok: true,
      data: [
        {
          annonce: annonceA,
          photo: { url: expect.stringContaining('token=t-'), texteAlternatif: 'Le groupe', legende: 'Au départ' },
        },
        { annonce: annonceB, photo: null },
      ],
    });
    const signature = fetchMock.mock.calls.find(([url]) => String(url).includes('/storage/v1/object/sign/'));
    expect(JSON.parse(String(signature?.[1]?.body)).paths).toEqual([`${idA}/a1.jpg`]);
  });

  it('si les photos ne se signent pas, garde les actualités sans photo', async () => {
    configurerSupabase();
    vi.stubGlobal(
      'fetch',
      routeur({
        photos: [{ annonce_id: idA, chemin: `${idA}/a1.jpg`, texte_alternatif: 'Le groupe', legende: null }],
        signature: reponseJson({ message: 'refus' }, 400),
      }),
    );
    const resultat = await getAccueilAnnonces();
    expect(resultat.ok).toBe(true);
    if (resultat.ok) expect(resultat.data.map((item) => item.photo)).toEqual([null, null]);
  });

  it('sans actualité publiée, renvoie une liste vide sans demander de photos', async () => {
    configurerSupabase();
    const fetchMock = routeur({ annonces: [] });
    vi.stubGlobal('fetch', fetchMock);
    await expect(getAccueilAnnonces()).resolves.toEqual({ ok: true, data: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('une coupure renvoie unavailable, jamais une liste vide', async () => {
    configurerSupabase();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('fetch failed');
    }));
    await expect(getAccueilAnnonces()).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('formatPrix', () => {
  it('une formation réellement gratuite affiche « Formation gratuite »', () => {
    expect(formatPrix({ gratuite: true, prix_texte: null })).toBe('Formation gratuite');
  });

  it('un tarif non renseigné affiche « Tarif à confirmer », sans montant inventé', () => {
    expect(formatPrix({ gratuite: false, prix_texte: null })).toBe('Tarif à confirmer');
    expect(formatPrix({ gratuite: false, prix_texte: '   ' })).toBe('Tarif à confirmer');
  });

  it('un tarif saisi par le bureau est affiché tel quel', () => {
    expect(formatPrix({ gratuite: false, prix_texte: '450 €' })).toBe('450 €');
  });
});
