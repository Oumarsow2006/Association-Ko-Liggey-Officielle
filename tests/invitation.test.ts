import { describe, it, expect } from 'vitest';
import { createInvitationToken, hashToken, isInvitationUsable } from '@/lib/invitation';

const now = new Date('2026-12-10T12:00:00Z');
const future = new Date('2026-12-24T12:00:00Z');
const past = new Date('2026-12-01T12:00:00Z');

describe('createInvitationToken', () => {
  it('produit un jeton long dont le hash correspond', () => {
    const { token, tokenHash } = createInvitationToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(tokenHash).toBe(hashToken(token));
  });

  it('produit un jeton différent à chaque appel', () => {
    expect(createInvitationToken().token).not.toBe(createInvitationToken().token);
  });
});

describe('isInvitationUsable', () => {
  const { token, tokenHash } = createInvitationToken();

  it('accepte un bon jeton non utilisé et non expiré', () => {
    expect(isInvitationUsable({ tokenHash, expiresAt: future, usedAt: null }, token, now)).toBe(true);
  });

  it('refuse un jeton expiré', () => {
    expect(isInvitationUsable({ tokenHash, expiresAt: past, usedAt: null }, token, now)).toBe(false);
  });

  it('refuse un jeton déjà utilisé', () => {
    expect(isInvitationUsable({ tokenHash, expiresAt: future, usedAt: past }, token, now)).toBe(false);
  });

  it('refuse un mauvais jeton', () => {
    expect(isInvitationUsable({ tokenHash, expiresAt: future, usedAt: null }, 'x'.repeat(43), now)).toBe(false);
  });
});
