'use client';

import { submitMembershipRequest } from '@/app/adherer/actions';
import { acceptInvitation } from '@/app/adhesion/actions';
import { TextField } from '@/components/forms/fields';
import { PublicForm } from '@/components/forms/PublicForm';

/**
 * Demande d'adhésion. Avec `invitation`, la demande est rattachée à l'invitation :
 * le courriel est alors celui de l'invitation, et il ne peut pas être modifié.
 */
export function MembershipForm({ invitation }: { invitation?: { courriel: string } }) {
  return (
    <PublicForm
      action={invitation ? acceptInvitation : submitMembershipRequest}
      succes="Votre demande d’adhésion est enregistrée. Le bureau l’examinera."
    >
      {({ errors, text }) => (
        <>
          <TextField id="nom" name="nom" label="Nom" required autoComplete="name" error={errors?.nom} defaultValue={text('nom')} />
          <TextField
            id="courriel"
            name="courriel"
            label="Courriel"
            type="email"
            required
            autoComplete="email"
            readOnly={Boolean(invitation)}
            error={errors?.courriel}
            defaultValue={invitation ? invitation.courriel : text('courriel')}
          />
          <TextField
            id="message"
            name="message"
            label="Message (facultatif)"
            multiline
            error={errors?.message}
            defaultValue={text('message')}
          />
        </>
      )}
    </PublicForm>
  );
}
