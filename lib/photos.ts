/** Bucket Supabase Storage des photos des publications. Privé : on y lit par URL signée. */
export const BUCKET_PHOTOS = 'actualites';

export const MAX_PHOTOS_PAR_PUBLICATION = 8;
export const MAX_PHOTOS_PAR_ENVOI = 4;
export const TAILLE_MAX_PHOTO = 5 * 1024 * 1024;
export const TEXTE_ALTERNATIF_MAX = 300;
export const LEGENDE_MAX = 200;
/** Durée de validité d'une URL de photo, en secondes. Les pages qui les créent ne sont jamais mises en cache. */
export const DUREE_URL_PHOTO = 3600;

export type TypePhoto = 'image/jpeg' | 'image/png' | 'image/webp';

const EXTENSIONS: Record<TypePhoto, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ASCII = (texte: string) => Array.from(texte, (c) => c.charCodeAt(0));

/**
 * Format réel d'une image, lu sur ses premiers octets. Le type déclaré par le navigateur n'est pas fiable :
 * un SVG ou un texte renvoyé comme une image est refusé.
 */
export function detecterTypePhoto(entete: Uint8Array): TypePhoto | null {
  const commence = (signature: number[], decalage = 0) =>
    entete.length >= decalage + signature.length && signature.every((octet, i) => entete[decalage + i] === octet);

  if (commence([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (commence([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (commence(ASCII('RIFF')) && commence(ASCII('WEBP'), 8)) return 'image/webp';
  return null;
}

/**
 * Texte facultatif d'une photo (texte alternatif ou légende) : blanc ou absent donne `null`, pour que la base
 * n'enregistre jamais une chaîne vide. Au-delà de `max` caractères, la saisie est refusée.
 */
export function texteFacultatif(saisie: string, max: number): { valeur: string | null } | { trop_long: true } {
  const valeur = saisie.trim();
  if (Array.from(valeur).length > max) return { trop_long: true };
  return { valeur: valeur === '' ? null : valeur };
}

/** Chemin de la photo dans le bucket : dossier de la publication, nom aléatoire, extension selon le format réel. */
export function cheminPhoto(annonceId: string, type: TypePhoto, identifiant: string): string {
  return `${annonceId}/${identifiant}.${EXTENSIONS[type]}`;
}

/** Dossier de la photo d’accueil dans le bucket. Seule la photo enregistrée y est lisible par le public (migration 0014). */
export const DOSSIER_PHOTO_ACCUEIL = 'accueil';

/** Chemin de la photo d’accueil : dossier « accueil », nom aléatoire, extension selon le format réel. */
export function cheminPhotoAccueil(type: TypePhoto, identifiant: string): string {
  return `${DOSSIER_PHOTO_ACCUEIL}/${identifiant}.${EXTENSIONS[type]}`;
}
