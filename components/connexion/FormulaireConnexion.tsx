'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { signIn, type EtatConnexion } from '@/app/connexion/actions';

/** Erreurs : formulées pour la personne qui se connecte, sans détail technique. */
const ERREURS: Record<NonNullable<EtatConnexion['erreur']>, string> = {
  identifiants: 'Le courriel ou le mot de passe ne correspond pas. Vérifiez-les puis réessayez.',
  acces: 'Ce compte n’a pas accès à l’espace du bureau. Si vous pensez que c’est une erreur, contactez le bureau de l’association.',
  config: 'La connexion est momentanément indisponible. Réessayez plus tard.',
};

const ETAT_INITIAL: EtatConnexion = { courriel: '' };

function BoutonConnexion() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="button" disabled={pending} aria-disabled={pending}>
      {pending ? 'Connexion en cours…' : 'Se connecter'}
    </button>
  );
}

/**
 * Formulaire de connexion. Après une erreur, le courriel reste saisi ; le mot de passe est toujours vidé.
 * « information » affiche un message sans caractère d’erreur (par exemple après une déconnexion).
 */
export function FormulaireConnexion({ information }: { information?: string }) {
  const [etat, action] = useActionState(signIn, ETAT_INITIAL);
  const texteErreur = etat.erreur ? ERREURS[etat.erreur] : undefined;
  const identifiantsRefuses = etat.erreur === 'identifiants';

  return (
    <>
      {texteErreur ? (
        <p role="alert" className="form-alert">
          {texteErreur}
        </p>
      ) : null}
      {!texteErreur && information ? (
        <p role="status" className="form-status">
          {information}
        </p>
      ) : null}
      <form action={action} className="form connexion-form">
        <div className="field">
          <label htmlFor="courriel">Courriel</label>
          <input
            id="courriel"
            name="courriel"
            type="email"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={etat.courriel}
            aria-invalid={identifiantsRefuses || undefined}
          />
        </div>
        <div className="field">
          <label htmlFor="motdepasse">Mot de passe</label>
          <input
            id="motdepasse"
            name="motdepasse"
            type="password"
            required
            autoComplete="current-password"
            aria-invalid={identifiantsRefuses || undefined}
          />
        </div>
        <BoutonConnexion />
      </form>
    </>
  );
}
