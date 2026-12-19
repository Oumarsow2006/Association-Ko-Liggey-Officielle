'use client';

import { submitRegistration } from '@/app/formations/[slug]/actions';
import { ChampDynamique, TextField } from '@/components/forms/fields';
import { PublicForm } from '@/components/forms/PublicForm';
import type { CleChamp, FormField } from '@/lib/registration';

const AUTOCOMPLETE: Record<CleChamp, string> = {
  prenom: 'given-name',
  nom: 'family-name',
  courriel: 'email',
};

/**
 * Formulaire d’inscription. Les champs suivent l’ordre enregistré par le bureau. Les champs par défaut
 * (prénom, nom, courriel) sont des champs texte ; les autres sont des champs personnalisés.
 */
export function RegistrationForm({ formationSlug, champs }: { formationSlug: string; champs: FormField[] }) {
  return (
    <PublicForm
      action={submitRegistration.bind(null, formationSlug)}
      succes="Votre demande a bien été reçue. Le bureau choisit les participants."
    >
      {({ errors, values, text }) => (
        <>
          {champs.map((champ) =>
            champ.cle ? (
              <TextField
                key={champ.id}
                id={champ.cle}
                name={champ.cle}
                label={champ.label}
                type={champ.cle === 'courriel' ? 'email' : 'text'}
                required={champ.required}
                aide={champ.aide}
                autoComplete={AUTOCOMPLETE[champ.cle]}
                error={errors?.[champ.cle]}
                defaultValue={text(champ.cle)}
              />
            ) : (
              <ChampDynamique key={champ.id} field={champ} error={errors?.[champ.id]} value={values?.[champ.id]} />
            ),
          )}
        </>
      )}
    </PublicForm>
  );
}
