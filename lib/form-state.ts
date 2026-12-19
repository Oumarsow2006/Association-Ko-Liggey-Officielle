export type FormError = 'captcha' | 'closed' | 'unavailable' | 'invalid_invitation';

/** État renvoyé par la création d'une invitation : le lien n'est montré qu'une fois, au bureau. */
export type InviteState =
  | { status: 'idle' }
  | { status: 'created'; link: string; sent: boolean }
  | { status: 'error'; message: string };

/** État renvoyé par les actions de formulaire (utilisé avec useActionState). */
export type FormState =
  | { status: 'idle' }
  | { status: 'ok' }
  | { status: 'error'; error?: FormError; errors?: Record<string, string>; values?: Record<string, unknown> };
