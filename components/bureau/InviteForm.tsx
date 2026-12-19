'use client';

import { useActionState } from 'react';
import { creerInvitation } from '@/app/bureau/adhesions/actions';
import { SubmitButton } from '@/components/forms/SubmitButton';
import type { InviteState } from '@/lib/form-state';

const INITIAL: InviteState = { status: 'idle' };

/** Invitation par courriel. Le lien est affiché une seule fois : il n'est pas conservé en clair. */
export function InviteForm() {
  const [state, formAction] = useActionState(creerInvitation, INITIAL);

  return (
    <section>
      <h2>Inviter une personne</h2>
      <p>
        L’invitation permet à une personne de demander son adhésion sans créer de compte. Le lien est à usage unique et
        valable 14 jours.
      </p>
      <form action={formAction} className="form">
        <div className="field">
          <label htmlFor="invite-courriel">Courriel de la personne</label>
          <input id="invite-courriel" name="courriel" type="email" required autoComplete="off" />
        </div>
        <SubmitButton>Créer l’invitation</SubmitButton>
      </form>

      {state.status === 'error' ? (
        <p role="alert" className="form-alert">
          {state.message}
        </p>
      ) : null}

      {state.status === 'created' ? (
        <div className="empty-state" role="status">
          <p>
            {state.sent
              ? 'Un courriel d’invitation a été envoyé.'
              : 'Aucun courriel n’a été envoyé : l’envoi n’est pas encore configuré. Copiez ce lien et transmettez-le à la personne. Il ne sera plus affiché après avoir quitté cette page.'}
          </p>
          <div className="field">
            <label htmlFor="invite-lien">Lien d’invitation</label>
            <input
              id="invite-lien"
              type="text"
              readOnly
              value={state.link}
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
