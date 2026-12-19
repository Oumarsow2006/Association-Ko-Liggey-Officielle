'use client';

import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { Turnstile } from '@/components/Turnstile';
import { FormFeedback } from '@/components/forms/FormFeedback';
import { SubmitButton } from '@/components/forms/SubmitButton';
import type { FormState } from '@/lib/form-state';

const INITIAL: FormState = { status: 'idle' };

/** Ce que reçoit le contenu d'un formulaire : erreurs par champ, valeurs à réafficher après un échec. */
export interface FormView {
  errors?: Record<string, string>;
  values?: Record<string, unknown>;
  text: (key: string) => string | undefined;
}

/**
 * Coque commune des formulaires publics : état de l'action, focus sur la première erreur, message de succès,
 * bandeau d'erreur, Turnstile (si configuré) et bouton d'envoi. Les champs viennent de `children`.
 */
export function PublicForm({
  action,
  succes,
  children,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  succes: string;
  children: (view: FormView) => ReactNode;
}) {
  const [state, formAction] = useActionState(action, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (state.status === 'error') {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [state]);

  if (state.status === 'ok') {
    return (
      <div className="empty-state" role="status">
        <p>{succes}</p>
      </div>
    );
  }

  const errors = state.status === 'error' ? state.errors : undefined;
  const values = state.status === 'error' ? state.values : undefined;
  const text = (key: string) => (typeof values?.[key] === 'string' ? (values[key] as string) : undefined);

  return (
    <form ref={formRef} action={formAction} className="form">
      <FormFeedback error={state.status === 'error' ? state.error : undefined} />
      {children({ errors, values, text })}
      {siteKey ? <Turnstile siteKey={siteKey} resetWhen={state} /> : null}
      <SubmitButton>Envoyer ma demande</SubmitButton>
    </form>
  );
}
