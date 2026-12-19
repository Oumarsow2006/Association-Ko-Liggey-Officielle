'use server';

import { cookies } from 'next/headers';
import type { FormState } from '@/lib/form-state';
import { clientIp, readText, validateContact } from '@/lib/form-input';
import { hashToken, INVITATION_COOKIE } from '@/lib/invitation';
import { findUsableInvitation } from '@/lib/membership';
import { MAX_TEXT_LENGTH } from '@/lib/registration';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstile } from '@/lib/turnstile';

/**
 * Accepte l'invitation dont le jeton est dans le cookie posé par /invitation/[jeton].
 * Une demande d'origine « invitation » est créée et le lien est consommé, dans une seule transaction
 * (fonction `accepter_invitation`, migration 0003). Si la création échoue, le lien reste utilisable.
 * Le cookie n'est pas effacé ici : un changement de cookie fait re-rendre la page, ce qui remplacerait
 * le message de succès ou d'erreur. Un lien consommé n'est plus valable en base ; le cookie expire seul (30 minutes).
 */
export async function acceptInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = (await cookies()).get(INVITATION_COOKIE)?.value ?? '';

  const human = await verifyTurnstile(readText(formData, 'cf-turnstile-response'), await clientIp());
  if (!human) return { status: 'error', error: 'captcha' };

  const invitation = token ? await findUsableInvitation(token) : null;
  if (!invitation) return { status: 'error', error: 'invalid_invitation' };

  const nom = readText(formData, 'nom');
  const courriel = readText(formData, 'courriel');
  const message = readText(formData, 'message');
  const errors = validateContact(nom, courriel);
  if (courriel !== '' && courriel.toLowerCase() !== invitation.courriel.toLowerCase()) {
    errors.courriel = 'Ce courriel ne correspond pas à l’invitation.';
  }
  if (message.length > MAX_TEXT_LENGTH) errors.message = `Ce texte dépasse ${MAX_TEXT_LENGTH} caractères.`;
  if (Object.keys(errors).length > 0) return { status: 'error', errors, values: { nom, courriel, message } };

  const admin = createAdminClient();
  if (!admin) return { status: 'error', error: 'unavailable' };
  const { data, error } = await admin.rpc('accepter_invitation', {
    p_token_hash: hashToken(token),
    p_nom: nom,
    p_message: message,
  });
  if (error) return { status: 'error', error: 'unavailable' };
  if (!data) return { status: 'error', error: 'invalid_invitation' };
  return { status: 'ok' };
}
