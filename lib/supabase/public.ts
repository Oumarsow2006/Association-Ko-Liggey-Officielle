import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from '@/lib/env';

/** Au-delà de ce délai, une lecture publique est considérée comme indisponible. */
const READ_TIMEOUT_MS = 8000;
/** Durée de vie d'une lecture publique dans le cache de Next. Ce client ne lit que des données publiques (RLS). */
export const PUBLIC_CACHE_SECONDS = 60;

function fetchPublic(fresh: boolean): typeof fetch {
  return (input, init) =>
    fetch(input, {
      ...init,
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      ...(fresh ? { cache: 'no-store' as const } : { next: { revalidate: PUBLIC_CACHE_SECONDS } }),
    });
}

/**
 * Client avec la clé anonyme : ne lit que ce que la RLS rend public. Null si non configuré.
 * Les lectures sont gardées `PUBLIC_CACHE_SECONDS` secondes ; `fresh: true` lit la base directement
 * (à utiliser pour toute décision, comme accepter une inscription).
 */
export function createPublicClient({ fresh = false }: { fresh?: boolean } = {}) {
  const config = supabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchPublic(fresh) },
  });
}
