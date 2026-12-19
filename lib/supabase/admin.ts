import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Client `service_role` : contourne la RLS. Serveur uniquement.
 * Ne jamais l'importer depuis un composant client ni le préfixer NEXT_PUBLIC_.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (adresse, options = {}) => {
        const entetes = new Headers(options.headers);
        // supabase-js envoie aussi la clé en « Authorization: Bearer » ; une clé sb_secret_ n'est pas un JWT.
        if (key.startsWith('sb_secret_') && entetes.get('authorization') === `Bearer ${key}`) {
          entetes.delete('authorization');
        }
        return fetch(adresse, { ...options, headers: entetes });
      },
    },
  });
}
