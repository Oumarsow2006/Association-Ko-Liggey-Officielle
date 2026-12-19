/**
 * Lien YouTube facultatif d'une formation. Formes acceptées (https uniquement) :
 * https://www.youtube.com/watch?v=ID, https://m.youtube.com/watch?v=ID, https://youtu.be/ID,
 * https://www.youtube.com/embed/ID. Le lien est enregistré sous sa forme canonique (watch?v=ID).
 * La base refuse toute autre valeur (migration 0012).
 */

const HOTES_WATCH = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const IDENTIFIANT = /^[A-Za-z0-9_-]{11}$/;

export type ResultatLienYoutube = { ok: true; lien: string | null } | { ok: false };

/** Identifiant de vidéo (11 caractères) lu dans un lien accepté, ou null. */
function identifiantYoutube(saisie: string): string | null {
  let url: URL;
  try {
    url = new URL(saisie);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;

  let id: string | null = null;
  if (url.hostname === 'youtu.be') {
    id = url.pathname.slice(1);
  } else if (HOTES_WATCH.has(url.hostname)) {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (url.pathname.startsWith('/embed/')) id = url.pathname.slice('/embed/'.length);
  }
  return id !== null && IDENTIFIANT.test(id) ? id : null;
}

/** Saisie du bureau : vide donne `null` (pas de vidéo), un lien accepté donne sa forme canonique, sinon `ok: false`. */
export function normaliserLienYoutube(saisie: string): ResultatLienYoutube {
  const texte = saisie.trim();
  if (texte === '') return { ok: true, lien: null };
  const id = identifiantYoutube(texte);
  return id === null ? { ok: false } : { ok: true, lien: `https://www.youtube.com/watch?v=${id}` };
}

/** Identifiant de la vidéo d'un lien enregistré, ou null si le lien est absent ou invalide. */
export function idVideoYoutube(lien: string | null): string | null {
  return lien ? identifiantYoutube(lien) : null;
}

/** Adresse du lecteur intégré, en mode de confidentialité renforcé (youtube-nocookie), sans lecture automatique. */
export function urlIntegrationYoutube(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}
