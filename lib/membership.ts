import { hashToken, isInvitationUsable } from '@/lib/invitation';
import { createAdminClient } from '@/lib/supabase/admin';

interface InvitationRow {
  id: string;
  courriel: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
}

/**
 * Renvoie l'invitation si le jeton est valide, non utilisé et non expiré. Sinon null.
 * En cas d'erreur ou de configuration absente, renvoie null : le refus est le comportement sûr.
 */
export async function findUsableInvitation(token: string): Promise<{ id: string; courriel: string } | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  try {
    const { data } = await admin
      .from('invitations_adhesion')
      .select('id, courriel, token_hash, expires_at, used_at')
      .eq('token_hash', hashToken(token))
      .maybeSingle();
    const row = data as InvitationRow | null;
    if (!row) return null;
    const usable = isInvitationUsable(
      {
        tokenHash: row.token_hash,
        expiresAt: new Date(row.expires_at),
        usedAt: row.used_at ? new Date(row.used_at) : null,
      },
      token,
      new Date(),
    );
    return usable ? { id: row.id, courriel: row.courriel } : null;
  } catch {
    return null;
  }
}
