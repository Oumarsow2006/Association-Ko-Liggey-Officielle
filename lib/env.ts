export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/** Configuration publique de Supabase, ou null si elle n'est pas renseignée. */
export function supabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}
