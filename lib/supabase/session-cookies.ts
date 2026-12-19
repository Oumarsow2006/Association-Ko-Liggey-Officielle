/**
 * Options des cookies de session Supabase (lues par lib/supabase/server.ts et proxy.ts).
 * - httpOnly : le jeton n’est lu que par le serveur ; aucun code du navigateur n’utilise le client Supabase.
 * - secure : en production seulement (HTTPS).
 * La durée de vie (400 jours) est celle de @supabase/ssr : c’est elle qui fait survivre la session à la fermeture
 * du navigateur. La session ne se termine que par une déconnexion, une révocation de l’accès ou l’effacement des données.
 */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};
