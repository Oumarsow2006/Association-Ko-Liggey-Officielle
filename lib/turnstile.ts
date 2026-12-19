const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Au-delà de ce délai, la vérification échoue : le formulaire reste refusé au lieu de bloquer la réponse. */
const VERIFY_TIMEOUT_MS = 5000;

/**
 * Vérifie le jeton de la protection anti-robots auprès de Cloudflare.
 * Sans clé secrète : refus en production ; en développement, la vérification est ignorée avec un avertissement.
 * Toute erreur ou délai dépassé donne `false`.
 */
export async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') return false;
    console.warn('Turnstile : TURNSTILE_SECRET_KEY absente, vérification ignorée (développement seulement).');
    return true;
  }
  if (!token) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set('remoteip', ip);
    const res = await fetch(VERIFY_URL, { method: 'POST', body, signal: controller.signal });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
