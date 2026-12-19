import { headers } from 'next/headers';
import { MAX_TEXT_LENGTH, validateEmail } from '@/lib/registration';

/** Valeur texte d'un champ, sans espaces de début et de fin. Un fichier ou un champ absent donne ''. */
export function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

/** Valeurs cochées d'une question à cases : une par case, sans espaces, vides ignorées. */
export function readTexts(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim())
    .filter((value) => value !== '');
}

/** Erreurs des champs fixes : nom et courriel. */
export function validateContact(nom: string, courriel: string): Record<string, string> {
  const errors: Record<string, string> = {};
  if (nom === '') errors.nom = 'Ce champ est obligatoire.';
  else if (nom.length > MAX_TEXT_LENGTH) errors.nom = `Ce texte dépasse ${MAX_TEXT_LENGTH} caractères.`;
  if (courriel === '') errors.courriel = 'Ce champ est obligatoire.';
  else if (!validateEmail(courriel)) errors.courriel = 'Adresse courriel invalide.';
  return errors;
}

/** Première adresse IP transmise par le proxy hébergeur, ou null. Sert à la vérification anti-robots. */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
}
