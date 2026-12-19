import { createPublicClient } from '@/lib/supabase/public';
import { champsFormulaire, configurationChamps, retirerDoublons, type ChampRowDb } from '@/lib/champs';
import type { FormField } from '@/lib/registration';
import type { Categorie } from '@/lib/actualites';
import { BUCKET_PHOTOS, DUREE_URL_PHOTO } from '@/lib/photos';

export type Result<T> = { ok: true; data: T } | { ok: false; reason: 'not_configured' | 'unavailable' };

/** Libellé du tarif. Un tarif non saisi reste « Tarif à confirmer » : aucun montant n'est inventé. */
export function formatPrix(formation: Pick<Formation, 'gratuite' | 'prix_texte'>): string {
  if (formation.gratuite) return 'Formation gratuite';
  return formation.prix_texte && formation.prix_texte.trim() !== '' ? formation.prix_texte : 'Tarif à confirmer';
}

export interface Annonce {
  id: string;
  slug: string;
  titre: string;
  texte: string;
  categorie: Categorie;
  categorie_precision: string | null;
  /** Date d’actualité (AAAA-MM-JJ) : celle qui s’affiche et qui trie la rubrique. */
  date_actualite: string;
  /** Lien facultatif vers la publication vidéo sur un réseau social (migration 0013). Jamais un lecteur intégré. */
  lien_video: string | null;
  /** Horodatage technique de publication : il ne s’affiche pas. */
  publiee_le: string | null;
  created_at: string;
}

/**
 * Photo publique d'une publication : URL signée de courte durée. Le texte alternatif et la légende sont
 * facultatifs : `null` quand le bureau n'en a pas mis.
 */
export interface PhotoAnnonce {
  url: string;
  texteAlternatif: string | null;
  legende: string | null;
}

/** Une actualité de l'accueil, avec sa première photo si elle en a une. */
export interface ActualiteAccueil {
  annonce: Annonce;
  photo: PhotoAnnonce | null;
}

/** Nombre d'actualités montrées sur l'accueil. */
export const ACCUEIL_ANNONCES = 3;

type ClientPublic = NonNullable<ReturnType<typeof createPublicClient>>;

export interface Formation {
  id: string;
  slug: string;
  titre: string;
  description: string;
  dates_texte: string;
  lieu: string;
  date_debut: string | null;
  date_limite: string | null;
  gratuite: boolean;
  prix_texte: string | null;
  capacite: number | null;
  publiee: boolean;
  archivee: boolean;
  formulaire_version: number;
  lien_youtube: string | null;
  created_at: string;
}

/** Ligne de la table annonce_photos telle que lue par le site public. */
interface LignePhoto {
  annonce_id: string;
  chemin: string;
  texte_alternatif: string | null;
  legende: string | null;
}

const ANNONCE_COLUMNS =
  'id, slug, titre, texte, categorie, categorie_precision, date_actualite, lien_video, publiee_le, created_at';
const FORMATION_COLUMNS =
  'id, slug, titre, description, dates_texte, lieu, date_debut, date_limite, gratuite, prix_texte, capacite, publiee, archivee, formulaire_version, lien_youtube, created_at';

/**
 * Lecture d'une seule ligne. Une ligne absente donne `data: null` (page 404), alors qu'une erreur
 * (réseau, base en pause, mauvaise config) donne `unavailable`. Une exception ne casse jamais la page.
 */
async function readOne<T>(
  query: () => PromiseLike<{ data: T | null; error: unknown }>,
): Promise<Result<T | null>> {
  try {
    const { data, error } = await query();
    if (error) return { ok: false, reason: 'unavailable' };
    return { ok: true, data };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** Lecture d'une liste : une réponse vide (`null`) n'est jamais attendue, donc elle compte comme une panne. */
async function read<T>(query: () => PromiseLike<{ data: T | null; error: unknown }>): Promise<Result<T>> {
  const result = await readOne(query);
  if (!result.ok || result.data === null) return { ok: false, reason: 'unavailable' };
  return { ok: true, data: result.data };
}

/**
 * Actualités publiées, avec leur première photo, la plus récente d'abord (date d'actualité, puis publication).
 * Sans cache : une publication ou une dépublication apparaît tout de suite. Une photo manquante ou non signable
 * ne retire pas l'actualité.
 */
export async function getActualites(options: { limite?: number } = {}): Promise<Result<ActualiteAccueil[]>> {
  const client = createPublicClient({ fresh: true });
  if (!client) return { ok: false, reason: 'not_configured' };

  const requete = client
    .from('annonces')
    .select(ANNONCE_COLUMNS)
    .eq('publiee', true)
    .order('date_actualite', { ascending: false })
    .order('publiee_le', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  const annonces = await read(() =>
    (options.limite ? requete.limit(options.limite) : requete).retry(false) as unknown as PromiseLike<{
      data: Annonce[] | null;
      error: unknown;
    }>,
  );
  if (!annonces.ok) return annonces;
  if (annonces.data.length === 0) return { ok: true, data: [] };

  const photos = await premieresPhotos(client, annonces.data.map((annonce) => annonce.id));
  return { ok: true, data: annonces.data.map((annonce) => ({ annonce, photo: photos.get(annonce.id) ?? null })) };
}

/** Actualités de l'accueil : les plus récentes publiées (voir getActualites). */
export function getAccueilAnnonces(): Promise<Result<ActualiteAccueil[]>> {
  return getActualites({ limite: ACCUEIL_ANNONCES });
}

export interface PhotoAccueil {
  url: string;
  texteAlternatif: string;
}

/**
 * Photo principale de l’accueil enregistrée par le bureau, en URL signée. Null si aucune photo n’est enregistrée
 * ou si la lecture échoue (y compris migration 0014 absente) : la page garde alors sa photo d’origine.
 */
export async function getPhotoAccueil(): Promise<PhotoAccueil | null> {
  const client = createPublicClient({ fresh: true });
  if (!client) return null;
  try {
    const { data, error } = await client.from('accueil_photo').select('chemin, texte_alternatif').eq('id', 1).maybeSingle();
    const ligne = data as { chemin: string; texte_alternatif: string } | null;
    if (error || !ligne) return null;
    const { data: signee, error: erreurUrl } = await client.storage
      .from(BUCKET_PHOTOS)
      .createSignedUrl(ligne.chemin, DUREE_URL_PHOTO);
    if (erreurUrl || !signee) return null;
    return { url: signee.signedUrl, texteAlternatif: ligne.texte_alternatif };
  } catch {
    return null;
  }
}

/** Première photo de chaque publication, en URL signée. Une erreur donne un résultat vide, jamais une exception. */
async function premieresPhotos(client: ClientPublic, annonceIds: string[]): Promise<Map<string, PhotoAnnonce>> {
  const photos = new Map<string, PhotoAnnonce>();
  try {
    const lignes = await read(() =>
      client
        .from('annonce_photos')
        .select('annonce_id, chemin, texte_alternatif, legende')
        .in('annonce_id', annonceIds)
        .order('created_at', { ascending: true })
        .retry(false) as unknown as PromiseLike<{
        data: LignePhoto[] | null;
        error: unknown;
      }>,
    );
    if (!lignes.ok) return photos;

    const premieres = new Map<string, LignePhoto>();
    for (const ligne of lignes.data) {
      if (!premieres.has(ligne.annonce_id)) premieres.set(ligne.annonce_id, ligne);
    }
    if (premieres.size === 0) return photos;

    const { data, error } = await client.storage
      .from(BUCKET_PHOTOS)
      .createSignedUrls(
        [...premieres.values()].map((ligne) => ligne.chemin),
        DUREE_URL_PHOTO,
      );
    if (error || !data) return photos;

    const urlParChemin = new Map(
      data.flatMap((signee) => (signee.path && signee.signedUrl ? [[signee.path, signee.signedUrl] as const] : [])),
    );
    for (const [annonceId, ligne] of premieres) {
      const url = urlParChemin.get(ligne.chemin);
      if (url) photos.set(annonceId, { url, texteAlternatif: ligne.texte_alternatif, legende: ligne.legende });
    }
    return photos;
  } catch {
    return photos;
  }
}

/** Une publication non publiée n'est jamais lue ici : le filtre explicite double la RLS, il ne la remplace pas. */
export async function getAnnonce(slug: string): Promise<Result<Annonce | null>> {
  const client = createPublicClient();
  if (!client) return { ok: false, reason: 'not_configured' };
  return readOne(() =>
    client
      .from('annonces')
      .select(ANNONCE_COLUMNS)
      .eq('slug', slug)
      .eq('publiee', true)
      .maybeSingle()
      .retry(false) as unknown as PromiseLike<{ data: Annonce | null; error: unknown }>,
  );
}

/**
 * Photos d'une publication, dans l'ordre d'ajout. Lecture sans cache : une publication dépubliée ne doit
 * plus montrer ses photos. La RLS ne rend lisibles que les photos d'une publication publiée.
 */
export async function getPhotosAnnonce(annonceId: string): Promise<Result<PhotoAnnonce[]>> {
  const client = createPublicClient({ fresh: true });
  if (!client) return { ok: false, reason: 'not_configured' };

  const photos = await read(() =>
    client
      .from('annonce_photos')
      .select('chemin, texte_alternatif, legende')
      .eq('annonce_id', annonceId)
      .order('created_at', { ascending: true })
      .retry(false) as unknown as PromiseLike<{
      data: Omit<LignePhoto, 'annonce_id'>[] | null;
      error: unknown;
    }>,
  );
  if (!photos.ok) return photos;
  if (photos.data.length === 0) return { ok: true, data: [] };

  try {
    const { data, error } = await client.storage
      .from(BUCKET_PHOTOS)
      .createSignedUrls(
        photos.data.map((photo) => photo.chemin),
        DUREE_URL_PHOTO,
      );
    if (error || !data) return { ok: false, reason: 'unavailable' };

    const urlParChemin = new Map(
      data.flatMap((signee) => (signee.path && signee.signedUrl ? [[signee.path, signee.signedUrl] as const] : [])),
    );
    return {
      ok: true,
      data: photos.data.flatMap((photo) => {
        const url = urlParChemin.get(photo.chemin);
        return url ? [{ url, texteAlternatif: photo.texte_alternatif, legende: photo.legende }] : [];
      }),
    };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

export async function getPublishedFormations(): Promise<Result<Formation[]>> {
  const client = createPublicClient();
  if (!client) return { ok: false, reason: 'not_configured' };
  return read(() =>
    client
      .from('formations')
      .select(FORMATION_COLUMNS)
      .order('created_at', { ascending: false })
      .retry(false) as unknown as PromiseLike<{ data: Formation[] | null; error: unknown }>,
  );
}

/**
 * Une formation publiée et son formulaire. `fresh: true` lit la base sans cache : à utiliser pour
 * accepter une inscription, pour qu'une formation fermée ne reçoive plus de demandes.
 */
export async function getFormation(
  slug: string,
  options: { fresh?: boolean } = {},
): Promise<Result<{ formation: Formation; champs: FormField[] } | null>> {
  const client = createPublicClient({ fresh: options.fresh });
  if (!client) return { ok: false, reason: 'not_configured' };

  const formation = await readOne(() =>
    client
      .from('formations')
      .select(FORMATION_COLUMNS)
      .eq('slug', slug)
      .maybeSingle()
      .retry(false) as unknown as PromiseLike<{ data: Formation | null; error: unknown }>,
  );
  if (!formation.ok) return formation;
  if (formation.data === null) return { ok: true, data: null };
  const formationId = formation.data.id;

  // Toutes les colonnes : `cle`, `aide` et `archive_le` n’existent qu’après la migration 0010.
  const champs = await read(() =>
    client
      .from('champs_formulaire')
      .select('*')
      .eq('formation_id', formationId)
      .order('ordre', { ascending: true })
      .retry(false) as unknown as PromiseLike<{ data: ChampRowDb[] | null; error: unknown }>,
  );
  if (!champs.ok) return champs;

  // Même règle que la validation de l’envoi (app/formations/[slug]/actions.ts) : une seule liste pour les deux.
  const fields = retirerDoublons(champsFormulaire(configurationChamps(champs.data ?? [])));
  return { ok: true, data: { formation: formation.data, champs: fields } };
}
