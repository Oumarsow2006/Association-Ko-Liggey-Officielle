import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Cookie qui porte le jeton entre /invitation/[jeton] et le formulaire /adhesion : il évite de garder le jeton dans l'URL.
 * Il n'est lisible que par le serveur, expire après 30 minutes et n'est envoyé que sous /adhesion.
 */
export const INVITATION_COOKIE = 'ko_invitation';
export const INVITATION_COOKIE_PATH = '/adhesion';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

/**
 * Vérifie qu'une invitation peut encore être utilisée avec le jeton présenté.
 * Le jeton n'est jamais comparé en clair : seul son empreinte est stockée.
 */
export function isInvitationUsable(
  inv: { tokenHash: string; expiresAt: Date; usedAt: Date | null },
  presentedToken: string,
  now: Date,
): boolean {
  if (inv.usedAt !== null) return false;
  if (inv.expiresAt.getTime() <= now.getTime()) return false;
  const presented = Buffer.from(hashToken(presentedToken), 'hex');
  const stored = Buffer.from(inv.tokenHash, 'hex');
  if (presented.length !== stored.length) return false;
  return timingSafeEqual(presented, stored);
}
