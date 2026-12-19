/**
 * Lien facultatif vers une vidéo publiée sur un réseau social, pour une actualité ou une réalisation. Ce n’est pas un
 * lecteur : le site propose seulement un bouton qui ouvre la publication dans un nouvel onglet. Les liens YouTube sont
 * refusés ici (ils ne concernent que les formations). Une plateforme non reconnue reste acceptée, avec un libellé
 * générique. La base vérifie le format (migration 0013) ; cette règle est la référence.
 */

export const LIEN_VIDEO_MAX = 500;

/** Plateformes reconnues : le nom est affiché dans le bouton. Un sous-domaine (m.facebook.com) est reconnu aussi. */
const PLATEFORMES: { nom: string; hotes: string[] }[] = [
  { nom: 'Instagram', hotes: ['instagram.com', 'instagr.am'] },
  { nom: 'Facebook', hotes: ['facebook.com', 'fb.com', 'fb.watch'] },
  { nom: 'TikTok', hotes: ['tiktok.com'] },
  { nom: 'X', hotes: ['x.com', 'twitter.com'] },
  { nom: 'LinkedIn', hotes: ['linkedin.com'] },
];

/** Hôtes refusés : la vidéo d’une actualité ne passe pas par YouTube. */
const HOTES_REFUSES = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];

const NOM_HOTE = /^([a-z0-9-]+\.)+[a-z]{2,}$/;

export type ResultatLienVideo = { ok: true; lien: string | null } | { ok: false };

/** Vrai si l’hôte est le domaine lui-même ou un de ses sous-domaines. */
function appartient(hote: string, domaine: string): boolean {
  return hote === domaine || hote.endsWith(`.${domaine}`);
}

/** Adresse analysée et valable, ou null. La racine d’un site (sans chemin) n’est pas une publication. */
function adresseValable(saisie: string): URL | null {
  if (saisie.length > LIEN_VIDEO_MAX || /\s/.test(saisie)) return null;
  let url: URL;
  try {
    url = new URL(saisie);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return null;
  if (!NOM_HOTE.test(url.hostname)) return null;
  if (url.pathname === '/') return null;
  if (HOTES_REFUSES.some((domaine) => appartient(url.hostname, domaine))) return null;
  return url;
}

/** Saisie du bureau : vide donne `null` (pas de bouton), une adresse valable donne sa forme normalisée, sinon `ok: false`. */
export function normaliserLienVideo(saisie: string): ResultatLienVideo {
  const texte = saisie.trim();
  if (texte === '') return { ok: true, lien: null };
  const url = adresseValable(texte);
  return url === null ? { ok: false } : { ok: true, lien: url.href };
}

/** Libellé du bouton : « Voir la vidéo sur Instagram », ou « Voir la vidéo sur le réseau social » si non reconnu. */
export function libelleLienVideo(lien: string): string {
  const url = adresseValable(lien);
  const plateforme = url && PLATEFORMES.find((p) => p.hotes.some((hote) => appartient(url.hostname, hote)));
  return plateforme ? `Voir la vidéo sur ${plateforme.nom}` : 'Voir la vidéo sur le réseau social';
}

/** Lien à afficher sur le site : seulement s’il respecte encore les règles, sinon rien (jamais de bouton cassé). */
export function lienVideoAffichable(lien: string | null): string | null {
  if (lien === null) return null;
  return adresseValable(lien)?.href ?? null;
}
