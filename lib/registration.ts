/**
 * `choice` : une seule option (Choix). `multi` : plusieurs options (Cases à cocher), réponse = liste de textes.
 * `checkbox` : case unique oui/non. `text` et `date` : saisie libre.
 */
export type FieldType = 'text' | 'choice' | 'multi' | 'checkbox' | 'date';

/** Types dont le bureau saisit une liste d’options. */
export const TYPES_AVEC_OPTIONS: ReadonlySet<FieldType> = new Set<FieldType>(['choice', 'multi']);

/** Champs par défaut d’une formation : toujours présents, une seule fois chacun. */
export type CleChamp = 'prenom' | 'nom' | 'courriel';

export interface FormField {
  /** Clé de la réponse : `prenom`, `nom`, `courriel` pour les champs par défaut, sinon l’identifiant du champ. */
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: string[];
  aide?: string;
  /** Présent seulement pour un champ par défaut. */
  cle?: CleChamp;
}

export const MAX_TEXT_LENGTH = 2000;

export type ValidationResult =
  | { ok: true; data: Record<string, string | boolean | string[]> }
  | { ok: false; errors: Record<string, string>; values: Record<string, unknown> };

const REQUIRED = 'Ce champ est obligatoire.';

// Pas de ? & = / , ; : ni caractères de structure : le bureau clique sur un lien mailto:, et ces caractères y ajouteraient des paramètres.
const COURRIEL = /^[^\s@?&=/,;:<>"()[\]\\]+@[^\s@?&=/,;:<>"()[\]\\]+\.[^\s@?&=/,;:<>"()[\]\\]+$/;

/** Vérifie la forme d'une adresse courriel (pas son existence). */
export function validateEmail(value: string): boolean {
  const text = value.trim();
  return text.length <= 254 && COURRIEL.test(text);
}

/** Vrai si le texte est une date réelle au format AAAA-MM-JJ (le 30 février est refusé). */
export function isRealDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Textes cochés d’une question à cases : vides et non textes ignorés, espaces retirés. */
function valeursCochees(raw: unknown): string[] {
  const liste = Array.isArray(raw) ? raw : [raw];
  return liste.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim());
}

/**
 * Valide une saisie selon les champs d'une formation.
 * Les erreurs sont données par champ ; les valeurs saisies sont renvoyées pour pré-remplir le formulaire.
 */
export function validateRegistration(fields: FormField[], values: Record<string, unknown>): ValidationResult {
  const errors: Record<string, string> = {};
  const data: Record<string, string | boolean | string[]> = {};

  for (const field of fields) {
    const raw = values[field.id];

    if (field.type === 'checkbox') {
      const checked = raw === true || raw === 'on' || raw === 'true';
      if (field.required && !checked) errors[field.id] = REQUIRED;
      data[field.id] = checked;
      continue;
    }

    if (field.type === 'multi') {
      const cochees = [...new Set(valeursCochees(raw))];
      if (cochees.length === 0) {
        if (field.required) errors[field.id] = REQUIRED;
        continue;
      }
      if (cochees.some((option) => !field.options?.includes(option))) {
        errors[field.id] = 'Choix invalide.';
        continue;
      }
      // Dans l’ordre des options du formulaire, pas dans l’ordre de la saisie.
      data[field.id] = (field.options ?? []).filter((option) => cochees.includes(option));
      continue;
    }

    const text = typeof raw === 'string' ? raw.trim() : '';
    if (text === '') {
      if (field.required) errors[field.id] = REQUIRED;
      continue;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      errors[field.id] = `Ce texte dépasse ${MAX_TEXT_LENGTH} caractères.`;
      continue;
    }
    if (field.type === 'date') {
      if (isRealDate(text)) data[field.id] = text;
      else errors[field.id] = 'Date invalide (format AAAA-MM-JJ).';
      continue;
    }
    if (field.type === 'choice') {
      if (field.options?.includes(text)) data[field.id] = text;
      else errors[field.id] = 'Choix invalide.';
      continue;
    }
    data[field.id] = text;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  return { ok: true, data };
}
