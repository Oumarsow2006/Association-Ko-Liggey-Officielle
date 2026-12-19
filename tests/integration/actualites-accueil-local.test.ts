import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

/**
 * Tests contre une vraie instance Supabase locale : accueil des actualités (migration 0007). Même garde que les
 * autres tests locaux : ignorés sans SUPABASE_LOCAL_URL, SUPABASE_LOCAL_ANON_KEY et SUPABASE_LOCAL_SERVICE_ROLE_KEY,
 * et refusés si l'adresse n'est pas locale. Les clés viennent de l'environnement de la session, jamais du dépôt.
 */
const URL_LOCALE = process.env.SUPABASE_LOCAL_URL ?? '';
const ANON = process.env.SUPABASE_LOCAL_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ?? '';
const CONFIGURE = URL_LOCALE !== '' && ANON !== '' && SERVICE !== '';

if (CONFIGURE && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(URL_LOCALE)) {
  throw new Error('Ces tests n’acceptent qu’une instance locale (127.0.0.1 ou localhost), jamais un projet distant.');
}

const OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } };
const TIMEOUT = 60_000;

describe.skipIf(!CONFIGURE)('Supabase local : actualités de l’accueil', () => {
  const suffixe = randomUUID().slice(0, 8);
  const prefixe = `test-accueil-${suffixe}`;
  const creees: string[] = [];
  let admin: SupabaseClient;
  let visiteur: SupabaseClient;

  beforeAll(() => {
    admin = createClient(URL_LOCALE, SERVICE, OPTIONS);
    visiteur = createClient(URL_LOCALE, ANON, OPTIONS);
  });

  afterAll(async () => {
    if (creees.length > 0) await admin.from('annonces').delete().in('id', creees);
  });

  async function creer(valeurs: Record<string, unknown>): Promise<string> {
    const { data, error } = await admin
      .from('annonces')
      .insert({ slug: `${prefixe}-${randomUUID().slice(0, 8)}`, titre: 'Test accueil', ...valeurs })
      .select('id')
      .single();
    if (error || !data) throw error ?? new Error('insertion impossible');
    creees.push(data.id);
    return data.id;
  }

  /** Même requête que l'accueil (lib/content.ts), restreinte aux publications de ce test. */
  async function accueilDeCeTest(): Promise<{ titre: string; categorie_precision: string | null }[]> {
    const { data, error } = await visiteur
      .from('annonces')
      .select('titre, categorie_precision')
      .like('slug', `${prefixe}%`)
      .eq('publiee', true)
      .order('date_actualite', { ascending: false })
      .order('publiee_le', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(3);
    if (error) throw error;
    return data ?? [];
  }

  it(
    'un visiteur ne voit jamais un brouillon, ni sur l’accueil ni ailleurs',
    async () => {
      await creer({ titre: 'Brouillon', publiee: false });
      await creer({ titre: 'Publiée', publiee: true });
      const lus = await accueilDeCeTest();
      expect(lus.map((a) => a.titre)).toEqual(['Publiée']);
    },
    TIMEOUT,
  );

  it(
    'la publication la plus récente passe en tête, même si elle a été créée avant les autres',
    async () => {
      await creer({ titre: 'Publiée d’abord', publiee: true });
      const brouillon = await creer({ titre: 'Brouillon puis publié', publiee: false });
      await new Promise((resolve) => setTimeout(resolve, 20));
      await admin.from('annonces').update({ publiee: true }).eq('id', brouillon);
      const lus = await accueilDeCeTest();
      expect(lus.slice(0, 2).map((a) => a.titre)).toEqual(['Brouillon puis publié', 'Publiée d’abord']);
    },
    TIMEOUT,
  );

  it(
    'modifier le titre d’une publication ne change pas sa date de publication',
    async () => {
      const id = await creer({ titre: 'Avant', publiee: true });
      const lire = async () =>
        (await admin.from('annonces').select('publiee_le').eq('id', id).single()).data?.publiee_le ?? null;
      const avant = await lire();
      expect(avant).not.toBeNull();
      await admin.from('annonces').update({ titre: 'Après' }).eq('id', id);
      expect(await lire()).toBe(avant);
    },
    TIMEOUT,
  );

  it(
    'une réalisation « Autre » sans précision est refusée par la base, et sa précision est lisible du public',
    async () => {
      const { error } = await admin
        .from('annonces')
        .insert({ slug: `${prefixe}-sans-precision`, titre: 'Sans précision', categorie: 'autre' });
      expect(error?.code).toBe('23514');

      await creer({ titre: 'Avec précision', categorie: 'autre', categorie_precision: 'Démonstration', publiee: true });
      const lus = await accueilDeCeTest();
      expect(lus.find((a) => a.titre === 'Avec précision')?.categorie_precision).toBe('Démonstration');
    },
    TIMEOUT,
  );

  it(
    'trie par date d’actualité, pas par date de publication : une publication posée plus tard peut dater d’avant',
    async () => {
      // Dates futures : ces deux publications passent en tête, quelles que soient les autres de ce test.
      // La première est publiée avant la seconde (publiee_le plus ancien), mais datée après.
      await creer({ titre: 'Datée la plus récente', publiee: true, date_actualite: '2030-06-02' });
      await creer({ titre: 'Publiée après, datée plus tôt', publiee: true, date_actualite: '2030-06-01' });
      const lus = await accueilDeCeTest();
      expect(lus.slice(0, 2).map((a) => a.titre)).toEqual(['Datée la plus récente', 'Publiée après, datée plus tôt']);
    },
    TIMEOUT,
  );
});
