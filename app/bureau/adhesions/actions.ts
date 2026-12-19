'use server';

import { redirect } from 'next/navigation';
import { boardSession } from '@/lib/auth';
import { readText } from '@/lib/form-input';
import type { InviteState } from '@/lib/form-state';
import { createInvitationToken } from '@/lib/invitation';
import { sendMail } from '@/lib/mail';
import { validateEmail } from '@/lib/registration';
import { createAdminClient } from '@/lib/supabase/admin';

const DUREE_INVITATION_MS = 14 * 24 * 60 * 60 * 1000;

export async function accepterAdhesion(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const { data, error } = await supabase
    .from('demandes_adhesion')
    .update({ statut: 'acceptée' })
    .eq('id', readText(formData, 'id'))
    .select('id');
  if (error) redirect('/bureau/adhesions?message=erreur');
  if (!data || data.length === 0) redirect('/bureau/adhesions?message=introuvable');
  redirect('/bureau/adhesions?message=acceptee');
}

/**
 * Refuse une demande d'adhésion et supprime ce qui porte le courriel de la personne :
 * la demande, et l'invitation d'où elle vient. L'invitation part d'abord : si cela échoue,
 * la demande existe encore et peut être refusée à nouveau.
 */
export async function refuserAdhesion(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const id = readText(formData, 'id');

  const { data, error: readError } = await supabase
    .from('demandes_adhesion')
    .select('invitation_id')
    .eq('id', id)
    .maybeSingle();
  if (readError) redirect('/bureau/adhesions?message=erreur');

  const invitationId = (data as { invitation_id: string | null } | null)?.invitation_id ?? null;
  if (invitationId) {
    const { error } = await supabase.from('invitations_adhesion').delete().eq('id', invitationId);
    if (error) redirect('/bureau/adhesions?message=erreur');
  }

  const { error } = await supabase.from('demandes_adhesion').delete().eq('id', id);
  redirect(`/bureau/adhesions?message=${error ? 'erreur' : 'refuse'}`);
}

/**
 * Crée une invitation à adhérer, à usage unique et valable 14 jours. Seule l'empreinte du jeton est stockée.
 * Le lien n'est renvoyé qu'une fois, au bureau. Aucun compte n'est créé.
 */
export async function creerInvitation(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { userId } = await boardSession();

  const courriel = readText(formData, 'courriel');
  if (!validateEmail(courriel)) return { status: 'error', message: 'Adresse courriel invalide.' };

  const base = process.env.NEXT_PUBLIC_SITE_URL;
  if (!base) {
    return { status: 'error', message: 'L’adresse du site n’est pas configurée (NEXT_PUBLIC_SITE_URL).' };
  }
  const admin = createAdminClient();
  if (!admin) return { status: 'error', message: 'La configuration Supabase est absente.' };

  const { token, tokenHash } = createInvitationToken();
  const { error } = await admin.from('invitations_adhesion').insert({
    courriel,
    token_hash: tokenHash,
    expires_at: new Date(Date.now() + DUREE_INVITATION_MS).toISOString(),
    created_by: userId,
  });
  if (error) return { status: 'error', message: 'L’invitation n’a pas pu être créée. Réessayez.' };

  const link = `${base}/invitation/${token}`;
  const mail = await sendMail({
    to: courriel,
    subject: 'Invitation à adhérer à Ko Liggey',
    text: `Bonjour,\n\nLe bureau de Ko Liggey vous invite à adhérer à l’association. Ce lien est personnel, à usage unique et valable 14 jours :\n${link}\n`,
  });
  return { status: 'created', link, sent: mail.sent };
}
