import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { hashToken } from '@/lib/invitation';

/**
 * Tests contre une vraie instance Supabase locale (Docker, `npx supabase start`) :
 * migrations 0001 à 0004, droits d’accès (RLS et fonctions) et concurrence (places, invitations).
 * Ignorés sans SUPABASE_LOCAL_URL, SUPABASE_LOCAL_ANON_KEY et SUPABASE_LOCAL_SERVICE_ROLE_KEY.
 * Les clés ne sont jamais écrites dans le dépôt : elles sont passées dans l’environnement de la session de test.
 */
const URL_LOCALE = process.env.SUPABASE_LOCAL_URL ?? '';
const ANON = process.env.SUPABASE_LOCAL_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ?? '';
const CONFIGURE = URL_LOCALE !== '' && ANON !== '' && SERVICE !== '';

if (CONFIGURE && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(URL_LOCALE)) {
  throw new Error('Ces tests n’acceptent qu’une instance locale (127.0.0.1 ou localhost), jamais un projet distant.');
}

const OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } };
const MOT_DE_PASSE = 'Mot-de-passe-de-test-1';
const TIMEOUT = 30_000;
const suffixe = randomUUID().slice(0, 8);
let admin: SupabaseClient;

async function compte(courriel: string): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({ email: courriel, password: MOT_DE_PASSE, email_confirm: true });
  if (error || !data.user) throw error ?? new Error('compte non créé');
  return data.user.id;
}

async function connecte(courriel: string): Promise<SupabaseClient> {
  const client = createClient(URL_LOCALE, ANON, OPTIONS);
  const { error } = await client.auth.signInWithPassword({ email: courriel, password: MOT_DE_PASSE });
  if (error) throw error;
  return client;
}

async function formation(nom: string, capacite: number | null = null): Promise<string> {
  const { data, error } = await admin
    .from('formations')
    .insert({ slug: `${nom}-${suffixe}`, titre: nom, publiee: true, capacite })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

async function demande(formationId: string): Promise<string> {
  const { data, error } = await admin
    .from('demandes_formation')
    .insert({ formation_id: formationId, nom: 'Test', courriel: 'test@example.invalid', statut: 'reçue' })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

async function statuts(formationId: string): Promise<string[]> {
  const { data, error } = await admin.from('demandes_formation').select('statut').eq('formation_id', formationId);
  if (error) throw error;
  return data.map((ligne: { statut: string }) => ligne.statut);
}

describe.skipIf(!CONFIGURE)('Supabase local : migrations, droits et concurrence', () => {
  const courrielMembre = `membre-${suffixe}@example.invalid`;
  const courrielExterne = `externe-${suffixe}@example.invalid`;
  const comptes: string[] = [];
  let membre: SupabaseClient;
  let externe: SupabaseClient;
  let visiteur: SupabaseClient;

  beforeAll(async () => {
    admin = createClient(URL_LOCALE, SERVICE, OPTIONS);
    comptes.push(await compte(courrielMembre), await compte(courrielExterne));
    const { error } = await admin.rpc('add_board_member', { p_email: courrielMembre });
    if (error) throw error;
    membre = await connecte(courrielMembre);
    externe = await connecte(courrielExterne);
    visiteur = createClient(URL_LOCALE, ANON, OPTIONS);
  }, TIMEOUT);

  afterAll(async () => {
    for (const id of comptes) {
      await admin.from('membres_bureau').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id);
    }
  });

  describe('migrations', () => {
    it('les migrations 0001 à 0004 sont appliquées (colonne date_debut présente)', async () => {
      const { error } = await admin.from('formations').select('date_debut').limit(1);
      expect(error).toBeNull();
    }, TIMEOUT);
  });

  describe('droits d’accès (RLS et fonctions)', () => {
    it('un visiteur lit les annonces publiées, jamais les brouillons', async () => {
      const publiee = `publiee-${suffixe}`;
      const brouillon = `brouillon-${suffixe}`;
      const inserted = await admin.from('annonces').insert([
        { slug: publiee, titre: 'Publiée', publiee: true },
        { slug: brouillon, titre: 'Brouillon', publiee: false },
      ]);
      expect(inserted.error).toBeNull();
      const { data, error } = await visiteur.from('annonces').select('slug').in('slug', [publiee, brouillon]);
      expect(error).toBeNull();
      expect(data).toEqual([{ slug: publiee }]);
    }, TIMEOUT);

    it('un visiteur ne lit ni les demandes de formation ni les invitations', async () => {
      await demande(await formation(`visiteur-${suffixe}`));
      const demandes = await visiteur.from('demandes_formation').select('id');
      const invitations = await visiteur.from('invitations_adhesion').select('id');
      expect(demandes.error).not.toBeNull();
      expect(invitations.error).not.toBeNull();
    }, TIMEOUT);

    it('un compte connecté non membre ne lit aucune demande', async () => {
      const f = await formation(`externe-${suffixe}`);
      await demande(f);
      const { data, error } = await externe.from('demandes_formation').select('id').eq('formation_id', f);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }, TIMEOUT);

    it('un membre du bureau lit les demandes', async () => {
      const f = await formation(`lecture-${suffixe}`);
      await demande(f);
      const { data, error } = await membre.from('demandes_formation').select('id').eq('formation_id', f);
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    }, TIMEOUT);

    it('un visiteur ne peut appeler aucune fonction du bureau', async () => {
      const d = await demande(await formation(`appel-${suffixe}`));
      const retenir = await visiteur.rpc('retenir_demande', { p_demande: d });
      const accepter = await visiteur.rpc('accepter_invitation', { p_token_hash: 'inconnu', p_nom: 'Zoé', p_message: '' });
      expect(retenir.error).not.toBeNull();
      expect(accepter.error).not.toBeNull();
    }, TIMEOUT);

    it('un compte connecté non membre ne retient aucune demande', async () => {
      const d = await demande(await formation(`refus-${suffixe}`));
      const { data, error } = await externe.rpc('retenir_demande', { p_demande: d });
      expect(error).toBeNull();
      expect(data).toBeNull();
    }, TIMEOUT);

    it('un compte connecté ne peut pas ajouter un membre du bureau', async () => {
      const { error } = await membre.rpc('add_board_member', { p_email: courrielExterne });
      expect(error).not.toBeNull();
    }, TIMEOUT);

    it('les inscriptions publiques sont désactivées', async () => {
      const { error } = await visiteur.auth.signUp({ email: `nouveau-${suffixe}@example.invalid`, password: MOT_DE_PASSE });
      expect(error).not.toBeNull();
    }, TIMEOUT);
  });

  describe('concurrence des places', () => {
    it('dix décisions simultanées avec deux places retiennent exactement deux demandes', async () => {
      const f = await formation(`places-${suffixe}`, 2);
      const demandes = await Promise.all(Array.from({ length: 10 }, () => demande(f)));
      const resultats = await Promise.all(demandes.map((d) => membre.rpc('retenir_demande', { p_demande: d })));
      expect(resultats.every((r) => r.error === null)).toBe(true);
      const tous = await statuts(f);
      expect(tous.filter((s) => s === 'retenue')).toHaveLength(2);
      expect(tous.filter((s) => s === 'liste_attente')).toHaveLength(8);
    }, TIMEOUT);

    it('une même demande retenue cinq fois à la fois ne consomme qu’une place', async () => {
      const f = await formation(`meme-${suffixe}`, 1);
      const premiere = await demande(f);
      const seconde = await demande(f);
      await Promise.all(Array.from({ length: 5 }, () => membre.rpc('retenir_demande', { p_demande: premiere })));
      const autre = await membre.rpc('retenir_demande', { p_demande: seconde });
      expect(autre.data).toBe('liste_attente');
      expect((await statuts(f)).filter((s) => s === 'retenue')).toHaveLength(1);
    }, TIMEOUT);

    it('un enregistrement de formation qui échoue ne supprime pas les anciens champs', async () => {
      const f = await formation(`champs-${suffixe}`);
      await admin.from('champs_formulaire').insert({ formation_id: f, libelle: 'Ancien', type: 'text', ordre: 0 });
      const champsInvalides = [
        { libelle: 'Nouveau', type: 'text', obligatoire: false, options: null, ordre: 0 },
        { libelle: 'Cassé', type: 'inconnu', obligatoire: false, options: null, ordre: 1 },
      ];
      const r = await membre.rpc('enregistrer_formation', {
        p_id: f,
        p_titre: 'Titre',
        p_description: '',
        p_dates_texte: '',
        p_lieu: '',
        p_date_debut: null,
        p_date_limite: null,
        p_gratuite: true,
        p_prix_texte: null,
        p_capacite: null,
        p_publiee: true,
        p_archivee: false,
        p_remplacer_champs: true,
        p_champs: champsInvalides,
      });
      expect(r.error).not.toBeNull();
      const { data } = await admin.from('champs_formulaire').select('libelle').eq('formation_id', f);
      expect(data).toEqual([{ libelle: 'Ancien' }]);
    }, TIMEOUT);
  });

  describe('invitations à usage unique', () => {
    async function invitation(expiresAt = '2999-01-01T00:00:00Z'): Promise<{ id: string; hash: string }> {
      const hash = hashToken(randomUUID());
      const { data, error } = await admin
        .from('invitations_adhesion')
        .insert({ courriel: `invite-${suffixe}@example.invalid`, token_hash: hash, expires_at: expiresAt })
        .select('id')
        .single();
      if (error) throw error;
      return { id: data.id, hash };
    }

    it('dix acceptations simultanées ne créent qu’une seule demande', async () => {
      const inv = await invitation();
      const resultats = await Promise.all(
        Array.from({ length: 10 }, () =>
          admin.rpc('accepter_invitation', { p_token_hash: inv.hash, p_nom: 'Zoé', p_message: '' }),
        ),
      );
      expect(resultats.every((r) => r.error === null)).toBe(true);
      expect(resultats.filter((r) => r.data !== null)).toHaveLength(1);
      const { data } = await admin.from('demandes_adhesion').select('id').eq('invitation_id', inv.id);
      expect(data).toHaveLength(1);
    }, TIMEOUT);

    it('une erreur à la création ne consomme pas le lien', async () => {
      const inv = await invitation();
      const echec = await admin.rpc('accepter_invitation', { p_token_hash: inv.hash, p_nom: null, p_message: '' });
      expect(echec.error).not.toBeNull();
      const reussite = await admin.rpc('accepter_invitation', { p_token_hash: inv.hash, p_nom: 'Zoé', p_message: '' });
      expect(reussite.data).not.toBeNull();
    }, TIMEOUT);

    it('un lien expiré ne crée rien', async () => {
      const inv = await invitation('2000-01-01T00:00:00Z');
      const r = await admin.rpc('accepter_invitation', { p_token_hash: inv.hash, p_nom: 'Zoé', p_message: '' });
      expect(r.error).toBeNull();
      expect(r.data).toBeNull();
    }, TIMEOUT);
  });
});
