import { cookies } from 'next/headers';
import { EtatVide } from '@/components/EtatVide';
import { MembershipForm } from '@/components/forms/MembershipForm';
import { INVITATION_COOKIE } from '@/lib/invitation';
import { findUsableInvitation } from '@/lib/membership';

export const dynamic = 'force-dynamic';

// Pas de jeton dans l'adresse : il est lu dans le cookie posé par /invitation/[jeton].
export default async function AdhesionInvitationPage() {
  const token = (await cookies()).get(INVITATION_COOKIE)?.value;
  const invitation = token ? await findUsableInvitation(token) : null;

  if (!invitation) {
    return (
      <div className="container">
        <h1>Invitation</h1>
        <EtatVide>Ce lien d’invitation n’est plus valable. Ouvrez à nouveau le lien reçu par courriel.</EtatVide>
      </div>
    );
  }

  return (
    <div className="container">
      <h1>Demande d’adhésion</h1>
      <p>Vous avez été invitée ou invité à adhérer. Confirmez vos informations ci-dessous.</p>
      <MembershipForm invitation={{ courriel: invitation.courriel }} />
    </div>
  );
}
