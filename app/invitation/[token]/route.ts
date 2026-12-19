import { NextResponse, type NextRequest } from 'next/server';
import { INVITATION_COOKIE, INVITATION_COOKIE_PATH } from '@/lib/invitation';
import { findUsableInvitation } from '@/lib/membership';

export const dynamic = 'force-dynamic';

/**
 * Lien reçu par courriel : /invitation/<jeton>.
 * Le jeton est validé, puis placé dans un cookie httpOnly et l'on redirige vers /adhesion, sans jeton dans l'adresse.
 * Ainsi le jeton n'apparaît plus dans la barre d'adresse ni dans les en-têtes Referer envoyés aux ressources tierces.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = await findUsableInvitation(token);
  const response = NextResponse.redirect(new URL(INVITATION_COOKIE_PATH, request.url), 303);
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('Cache-Control', 'no-store');

  if (invitation) {
    response.cookies.set(INVITATION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: INVITATION_COOKIE_PATH,
      maxAge: 30 * 60,
    });
  } else {
    response.cookies.delete({ name: INVITATION_COOKIE, path: INVITATION_COOKIE_PATH });
  }
  return response;
}
