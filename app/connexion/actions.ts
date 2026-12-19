'use server';

import { redirect } from 'next/navigation';
import { readText } from '@/lib/form-input';
import { createSessionClient } from '@/lib/supabase/server';

/**
 * Résultat d’une connexion refusée. Le courriel est renvoyé pour être ressaisi, jamais le mot de passe.
 * Une connexion réussie redirige et ne renvoie rien.
 */
export type EtatConnexion = {
  erreur?: 'config' | 'identifiants' | 'acces';
  courriel: string;
};

/** Connexion du bureau. Aucun compte public : seuls les comptes créés dans Supabase peuvent se connecter. */
export async function signIn(_etat: EtatConnexion, formData: FormData): Promise<EtatConnexion> {
  const courriel = readText(formData, 'courriel');
  const supabase = await createSessionClient();
  if (!supabase) return { erreur: 'config', courriel };

  const password = typeof formData.get('motdepasse') === 'string' ? (formData.get('motdepasse') as string) : '';
  if (courriel === '' || password === '') return { erreur: 'identifiants', courriel };

  const { error } = await supabase.auth.signInWithPassword({ email: courriel, password });
  if (error) return { erreur: 'identifiants', courriel };

  const { data: isMember } = await supabase.rpc('est_membre_bureau');
  if (isMember !== true) {
    await supabase.auth.signOut({ scope: 'local' });
    return { erreur: 'acces', courriel };
  }
  redirect('/bureau');
}

/**
 * Déconnexion de cet appareil seulement (scope « local ») : les autres appareils du membre restent connectés.
 * Le scope par défaut de Supabase (« global ») révoquerait toutes les sessions du membre.
 */
export async function signOut(): Promise<void> {
  const supabase = await createSessionClient();
  if (supabase) await supabase.auth.signOut({ scope: 'local' });
  redirect('/connexion?message=deconnecte');
}

/**
 * Déconnexion de tous les appareils du membre (scope « global » : toutes ses sessions sont révoquées).
 * Action séparée de la déconnexion de l’appareil ; l’interface demande une confirmation avant de l’envoyer.
 */
export async function signOutTousAppareils(): Promise<void> {
  const supabase = await createSessionClient();
  if (supabase) await supabase.auth.signOut({ scope: 'global' });
  redirect('/connexion?message=deconnecte-partout');
}
