import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseConfig } from '@/lib/env';
import { SESSION_COOKIE_OPTIONS } from '@/lib/supabase/session-cookies';

export type SessionClient = NonNullable<Awaited<ReturnType<typeof createSessionClient>>>;

/**
 * Client lié à la session de la personne connectée (cookies).
 * Sert aux pages et actions du bureau : la RLS limite ce qu'il peut lire et écrire.
 */
export async function createSessionClient() {
  const config = supabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Appelé depuis un composant serveur : ignoré, le proxy rafraîchit la session.
        }
      },
    },
  });
}
