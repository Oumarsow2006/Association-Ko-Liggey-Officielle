import type { FormError } from '@/lib/form-state';

const MESSAGES: Record<FormError, string> = {
  captcha: 'La vérification anti-robots a échoué. Réessayez.',
  closed: 'Cette formation n’accepte plus de demandes.',
  unavailable: 'Le service est momentanément indisponible. Réessayez plus tard.',
  invalid_invitation: 'Ce lien d’invitation n’est plus valable.',
};

/** Message général d'un formulaire, lu par les lecteurs d'écran grâce à role="alert". */
export function FormFeedback({ error }: { error?: FormError }) {
  if (!error) return null;
  return (
    <p role="alert" className="form-alert">
      {MESSAGES[error]}
    </p>
  );
}
