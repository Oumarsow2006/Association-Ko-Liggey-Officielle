import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

/**
 * Tests contre une vraie instance Supabase locale : suppression d'une formation (migration 0005) et photos
 * des publications avec le bucket « actualites » (migration 0006). Même garde que supabase-local.test.ts :
 * ignorés sans SUPABASE_LOCAL_URL, SUPABASE_LOCAL_ANON_KEY et SUPABASE_LOCAL_SERVICE_ROLE_KEY, et refusés
 * si l'adresse n'est pas locale. Les clés viennent de l'environnement de la session, jamais du dépôt.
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
const TIMEOUT = 60_000;
const BUCKET = 'actualites';
const suffixe = randomUUID().slice(0, 8);
/** En-tête JPEG minimal : le serveur contrôle le type MIME déclaré, pas le contenu. */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const CINQ_MO = 5 * 1024 * 1024;

let admin: SupabaseClient;

function fichier(octets: Uint8Array, type: string): Blob {
  return new Blob([octets as BlobPart], { type });
}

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

async function compter(table: string, colonne: string, valeur: string): Promise<number> {
  const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq(colonne, valeur);
  if (error) throw error;
  return count ?? 0;
}

/** Vrai si le fichier existe, vu par le service (qui ne passe pas par la RLS). */
async function fichierExiste(chemin: string): Promise<boolean> {
  const { data } = await admin.storage.from(BUCKET).download(chemin);
  return data !== null;
}

describe.skipIf(!CONFIGURE)('Supabase local : suppression de formation et photos des publications', () => {
  const courrielMembre = `membre-photos-${suffixe}@example.invalid`;
  const courrielExterne = `externe-photos-${suffixe}@example.invalid`;
  const comptes: string[] = [];
  const annoncesCreees: string[] = [];
  const formationsCreees: string[] = [];
  const chemins: string[] = [];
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
    if (!admin) return;
    if (chemins.length > 0) await admin.storage.from(BUCKET).remove(chemins);
    if (annoncesCreees.length > 0) await admin.from('annonces').delete().in('id', annoncesCreees);
    if (formationsCreees.length > 0) await admin.from('formations').delete().in('id', formationsCreees);
    for (const id of comptes) {
      await admin.from('membres_bureau').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id);
    }
  });

  /** Publication créée par le bureau (session de membre, donc RLS réelle). */
  async function annonce(nom: string, publiee: boolean): Promise<string> {
    const { data, error } = await membre
      .from('annonces')
      .insert({ slug: `${nom}-${suffixe}`, titre: nom, texte: 'Texte de test', publiee })
      .select('id')
      .single();
    if (error) throw error;
    annoncesCreees.push(data.id);
    return data.id;
  }

  /** Le bureau envoie une photo dans le dossier de sa publication, puis enregistre la ligne. */
  async function photo(annonceId: string, nom: string): Promise<string> {
    const chemin = `${annonceId}/${nom}-${suffixe}.jpg`;
    const { error: envoi } = await membre
      .storage.from(BUCKET)
      .upload(chemin, fichier(JPEG, 'image/jpeg'), { contentType: 'image/jpeg', upsert: false });
    if (envoi) throw envoi;
    chemins.push(chemin);
    const { error } = await membre
      .from('annonce_photos')
      .insert({ annonce_id: annonceId, chemin, texte_alternatif: `Texte de ${nom}` });
    if (error) throw error;
    return chemin;
  }

  /** Formation publiée avec un champ et un nombre donné de demandes d'inscription (écrites par le service). */
  async function formation(nom: string, demandes: number): Promise<string> {
    const { data, error } = await admin
      .from('formations')
      .insert({ slug: `${nom}-${suffixe}`, titre: nom, publiee: true })
      .select('id')
      .single();
    if (error) throw error;
    const id = data.id as string;
    formationsCreees.push(id);
    const champ = await admin.from('champs_formulaire').insert({ formation_id: id, libelle: 'Question', type: 'text' });
    if (champ.error) throw champ.error;
    for (let i = 0; i < demandes; i++) {
      const { error: erreurDemande } = await admin.from('demandes_formation').insert({
        formation_id: id,
        nom: `Personne ${i}`,
        courriel: `personne-${i}-${suffixe}@example.invalid`,
        statut: 'reçue',
      });
      if (erreurDemande) throw erreurDemande;
    }
    return id;
  }

  describe('suppression d’une formation (migration 0005)', () => {
    it('un visiteur ne peut pas appeler la fonction de suppression', async () => {
      const id = await formation('visiteur-supprime', 0);
      const { error } = await visiteur.rpc('supprimer_formation', { p_id: id, p_demandes_attendues: 0 });
      expect(error?.message).toMatch(/permission denied/);
      expect(await compter('formations', 'id', id)).toBe(1);
    }, TIMEOUT);

    it('un compte connecté non membre ne voit pas la formation et ne la supprime pas', async () => {
      const id = await formation('externe-supprime', 1);
      const { error } = await externe.rpc('supprimer_formation', { p_id: id, p_demandes_attendues: 1 });
      expect(error?.message).toContain('formation introuvable');
      expect(await compter('formations', 'id', id)).toBe(1);
      expect(await compter('demandes_formation', 'formation_id', id)).toBe(1);
    }, TIMEOUT);

    it('un décompte périmé ne supprime rien : une demande est arrivée entre-temps', async () => {
      const id = await formation('decompte-perime', 2);
      const { error } = await membre.rpc('supprimer_formation', { p_id: id, p_demandes_attendues: 0 });
      expect(error?.message).toContain('demandes_modifiees');
      expect(await compter('formations', 'id', id)).toBe(1);
      expect(await compter('demandes_formation', 'formation_id', id)).toBe(2);
    }, TIMEOUT);

    it('le bureau supprime la formation, ses champs et ses demandes, et la fonction renvoie le décompte', async () => {
      const id = await formation('suppression-reelle', 2);
      const { data, error } = await membre.rpc('supprimer_formation', { p_id: id, p_demandes_attendues: 2 });
      expect(error).toBeNull();
      expect(data).toBe(2);
      expect(await compter('formations', 'id', id)).toBe(0);
      expect(await compter('demandes_formation', 'formation_id', id)).toBe(0);
      expect(await compter('champs_formulaire', 'formation_id', id)).toBe(0);
    }, TIMEOUT);

    it('une formation inconnue renvoie formation introuvable, sans rien supprimer', async () => {
      const { error } = await membre.rpc('supprimer_formation', { p_id: randomUUID(), p_demandes_attendues: 0 });
      expect(error?.message).toContain('formation introuvable');
    }, TIMEOUT);
  });

  describe('bucket de stockage « actualites »', () => {
    it('le bucket est privé, limité à 5 Mo et aux formats JPEG, PNG et WebP', async () => {
      const { data, error } = await admin.storage.getBucket(BUCKET);
      expect(error).toBeNull();
      expect(data).toMatchObject({ public: false, file_size_limit: CINQ_MO });
      expect([...(data?.allowed_mime_types ?? [])].sort()).toEqual(['image/jpeg', 'image/png', 'image/webp']);
    }, TIMEOUT);

    it('le bureau envoie une photo dans le dossier de sa publication', async () => {
      const id = await annonce('photo-envoyee', true);
      const chemin = await photo(id, 'ok');
      expect(await fichierExiste(chemin)).toBe(true);
    }, TIMEOUT);

    it('un fichier SVG est refusé, même envoyé par le bureau', async () => {
      const id = await annonce('svg-refuse', true);
      const { error } = await membre
        .storage.from(BUCKET)
        .upload(`${id}/script-${suffixe}.svg`, fichier(new TextEncoder().encode('<svg></svg>'), 'image/svg+xml'), {
          contentType: 'image/svg+xml',
          upsert: false,
        });
      expect(error).not.toBeNull();
    }, TIMEOUT);

    it('une photo de plus de 5 Mo est refusée', async () => {
      const id = await annonce('trop-lourde', true);
      const { error } = await membre
        .storage.from(BUCKET)
        .upload(`${id}/lourde-${suffixe}.jpg`, fichier(new Uint8Array(CINQ_MO + 1), 'image/jpeg'), {
          contentType: 'image/jpeg',
          upsert: false,
        });
      expect(error).not.toBeNull();
    }, TIMEOUT);

    it('un visiteur ne peut ni ajouter ni supprimer un fichier', async () => {
      const id = await annonce('visiteur-stockage', true);
      const chemin = await photo(id, 'protegee');
      const ajout = await visiteur
        .storage.from(BUCKET)
        .upload(`${id}/intrus-${suffixe}.jpg`, fichier(JPEG, 'image/jpeg'), { contentType: 'image/jpeg' });
      expect(ajout.error).not.toBeNull();
      await visiteur.storage.from(BUCKET).remove([chemin]);
      expect(await fichierExiste(chemin)).toBe(true);
    }, TIMEOUT);

    it('un compte connecté non membre ne peut ni ajouter ni supprimer un fichier', async () => {
      const id = await annonce('externe-stockage', true);
      const chemin = await photo(id, 'protegee');
      const ajout = await externe
        .storage.from(BUCKET)
        .upload(`${id}/intrus-${suffixe}.jpg`, fichier(JPEG, 'image/jpeg'), { contentType: 'image/jpeg' });
      expect(ajout.error).not.toBeNull();
      await externe.storage.from(BUCKET).remove([chemin]);
      expect(await fichierExiste(chemin)).toBe(true);
    }, TIMEOUT);
  });

  describe('accès aux photos selon l’état de la publication', () => {
    it('un visiteur voit les photos d’une publication publiée, jamais celles d’un brouillon', async () => {
      const publiee = await annonce('lecture-publiee', true);
      const brouillon = await annonce('lecture-brouillon', false);
      const photoPubliee = await photo(publiee, 'vue');
      await photo(brouillon, 'cachee');
      const { data, error } = await visiteur
        .from('annonce_photos')
        .select('chemin')
        .in('annonce_id', [publiee, brouillon]);
      expect(error).toBeNull();
      expect(data).toEqual([{ chemin: photoPubliee }]);
    }, TIMEOUT);

    it('un visiteur obtient une URL signée et télécharge une photo publiée', async () => {
      const id = await annonce('url-publiee', true);
      const chemin = await photo(id, 'signee');
      const { data, error } = await visiteur.storage.from(BUCKET).createSignedUrls([chemin], 60);
      expect(error).toBeNull();
      const url = data?.[0]?.signedUrl;
      expect(url).toBeTruthy();
      const reponse = await fetch(url as string);
      expect(reponse.status).toBe(200);
    }, TIMEOUT);

    it('un visiteur ne peut pas signer ni télécharger une photo de brouillon, même avec son chemin', async () => {
      const id = await annonce('url-brouillon', false);
      const chemin = await photo(id, 'secrete');
      const { data } = await visiteur.storage.from(BUCKET).createSignedUrls([chemin], 60);
      expect(data?.[0]?.signedUrl ?? null).toBeNull();
      const { error } = await visiteur.storage.from(BUCKET).download(chemin);
      expect(error).not.toBeNull();
      // Le bureau, lui, voit le brouillon pour l'aperçu.
      const { data: pourBureau } = await membre.storage.from(BUCKET).download(chemin);
      expect(pourBureau).not.toBeNull();
    }, TIMEOUT);

    it('une photo devient visible quand la publication est publiée, et disparaît quand elle est dépubliée', async () => {
      const id = await annonce('bascule', false);
      const chemin = await photo(id, 'bascule');
      const lecture = () => visiteur.from('annonce_photos').select('chemin').eq('annonce_id', id);

      expect((await lecture()).data).toEqual([]);
      await membre.from('annonces').update({ publiee: true }).eq('id', id);
      expect((await lecture()).data).toEqual([{ chemin }]);
      await membre.from('annonces').update({ publiee: false }).eq('id', id);
      expect((await lecture()).data).toEqual([]);
    }, TIMEOUT);
  });

  describe('limites et contrôles des photos et des publications', () => {
    it('une publication accepte au plus huit photos', async () => {
      const id = await annonce('huit-photos', true);
      for (let i = 0; i < 8; i++) {
        const { error } = await membre
          .from('annonce_photos')
          .insert({ annonce_id: id, chemin: `${id}/ligne-${i}-${suffixe}.jpg`, texte_alternatif: `Photo ${i}` });
        expect(error).toBeNull();
      }
      const neuvieme = await membre
        .from('annonce_photos')
        .insert({ annonce_id: id, chemin: `${id}/ligne-9-${suffixe}.jpg`, texte_alternatif: 'Photo de trop' });
      expect(neuvieme.error?.message).toContain('trop de photos');
      expect(await compter('annonce_photos', 'annonce_id', id)).toBe(8);
    }, TIMEOUT);

    it('une insertion groupée qui dépasse huit photos est refusée en entier (code 23514), sans rien enregistrer', async () => {
      const id = await annonce('huit-groupes', true);
      for (let i = 0; i < 7; i++) {
        const { error } = await membre
          .from('annonce_photos')
          .insert({ annonce_id: id, chemin: `${id}/groupe-${i}-${suffixe}.jpg`, texte_alternatif: `Photo ${i}` });
        expect(error).toBeNull();
      }
      const deux = await membre.from('annonce_photos').insert([
        { annonce_id: id, chemin: `${id}/groupe-7-${suffixe}.jpg`, texte_alternatif: 'Photo 7' },
        { annonce_id: id, chemin: `${id}/groupe-8-${suffixe}.jpg`, texte_alternatif: 'Photo 8' },
      ]);
      expect(deux.error?.code).toBe('23514');
      expect(await compter('annonce_photos', 'annonce_id', id)).toBe(7);
    }, TIMEOUT);

    it('un texte alternatif vide ou blanc est refusé', async () => {
      const id = await annonce('alt-vide', true);
      const { error } = await membre
        .from('annonce_photos')
        .insert({ annonce_id: id, chemin: `${id}/vide-${suffixe}.jpg`, texte_alternatif: '   ' });
      expect(error).not.toBeNull();
    }, TIMEOUT);

    it('une catégorie inconnue est refusée, et une publication sans catégorie reçoit « annonce »', async () => {
      const id = await annonce('categorie-defaut', true);
      const { data } = await membre.from('annonces').select('categorie').eq('id', id).single();
      expect(data?.categorie).toBe('annonce');

      const refus = await membre
        .from('annonces')
        .insert({ slug: `categorie-inconnue-${suffixe}`, titre: 'Mauvaise catégorie', texte: 'x', publiee: true, categorie: 'inconnue' });
      expect(refus.error).not.toBeNull();
    }, TIMEOUT);

    it('supprimer une publication supprime ses lignes de photos, par cascade', async () => {
      const id = await annonce('cascade-photos', true);
      await photo(id, 'cascade');
      const { error } = await membre.from('annonces').delete().eq('id', id);
      expect(error).toBeNull();
      expect(await compter('annonce_photos', 'annonce_id', id)).toBe(0);
    }, TIMEOUT);
  });
});
