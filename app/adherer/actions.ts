'use server';

import type { FormState } from '@/lib/form-state';
import { clientIp, readText, validateContact } from '@/lib/form-input';
import { MAX_TEXT_LENGTH } from '@/lib/registration';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstile } from '@/lib/turnstile';

/** Enregistre une demande d'adhésion spontanée, à accepter ou refuser par le bureau. */
export async function submitMembershipRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const human = await verifyTurnstile(readText(formData, 'cf-turnstile-response'), await clientIp());
  if (!human) return { status: 'error', error: 'captcha' };

  const nom = readText(formData, 'nom');
  const courriel = readText(formData, 'courriel');
  const message = readText(formData, 'message');
  const errors = validateContact(nom, courriel);
  if (message.length > MAX_TEXT_LENGTH) errors.message = `Ce texte dépasse ${MAX_TEXT_LENGTH} caractères.`;
  if (Object.keys(errors).length > 0) return { status: 'error', errors, values: { nom, courriel, message } };

  const admin = createAdminClient();
  if (!admin) return { status: 'error', error: 'unavailable' };
  const { error } = await admin.from('demandes_adhesion').insert({
    nom,
    courriel,
    message,
    statut: 'reçue',
    origine: 'spontanée',
  });
  if (error) return { status: 'error', error: 'unavailable' };
  return { status: 'ok' };
}
