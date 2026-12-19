import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createSessionClient, type SessionClient } from '@/lib/supabase/server';

/**
 * Vérifie que la personne connectée est membre du bureau. Ce garde est mémorisé pour la durée d'une
 * requête (`cache` de React) : le layout et la page d'un même affichage ne refont pas la vérification.
 * Le proxy ne suffit pas : la vérification est faite ici, avant toute lecture ou écriture.
 */
const verifierBureau = cache(async (): Promise<{ supabase: SessionClient; userId: string }> => {
  const supabase = await createSessionClient();
  if (!supabase) redirect('/connexion?erreur=config');

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/connexion');

  const { data: isMember } = await supabase.rpc('est_membre_bureau');
  if (isMember !== true) redirect('/connexion?erreur=acces');

  return { supabase, userId: user.id };
});

/** Garde des pages du bureau (layout). */
export async function requireBoard(): Promise<{ userId: string }> {
  const { userId } = await verifierBureau();
  return { userId };
}

/** Pour les pages et actions du bureau : vérifie l'accès puis renvoie le client de session (soumis à la RLS). */
export async function boardSession(): Promise<{ supabase: SessionClient; userId: string }> {
  return verifierBureau();
}
