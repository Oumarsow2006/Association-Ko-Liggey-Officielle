import { formaterDateLongue } from '@/lib/calendrier';

/** Catégories d'une publication de la rubrique « Actualités et réalisations ». Valeurs stockées en base. */
export const CATEGORIES = ['annonce', 'activite', 'formation_terminee', 'autre'] as const;

export type Categorie = (typeof CATEGORIES)[number];

/** Longueur maximale de la précision de « Autre réalisation » (contrainte de la migration 0007). */
export const PRECISION_MAX = 80;

/** Longueur de l'extrait affiché sur l'accueil, en caractères. */
const EXTRAIT_LONGUEUR = 180;

const LIBELLES: Record<Categorie, string> = {
  annonce: 'Annonce',
  activite: 'Activité réalisée',
  formation_terminee: 'Formation terminée',
  autre: 'Autre réalisation',
};

/** Catégorie saisie dans un formulaire, ou null si elle n'est pas connue. */
export function parseCategorie(valeur: string): Categorie | null {
  return (CATEGORIES as readonly string[]).includes(valeur) ? (valeur as Categorie) : null;
}

/**
 * Précision saisie pour « Autre réalisation » : obligatoire, de 1 à 80 caractères. Les autres catégories n'en ont
 * aucune : une valeur envoyée par erreur est ignorée.
 */
export function precisionPour(
  categorie: Categorie,
  saisie: string,
): { precision: string | null } | { erreur: 'categorie_precision' } {
  if (categorie !== 'autre') return { precision: null };
  const precision = saisie.trim();
  const longueur = Array.from(precision).length;
  if (longueur === 0 || longueur > PRECISION_MAX) return { erreur: 'categorie_precision' };
  return { precision };
}

/** Libellé affiché : pour « Autre réalisation », la précision tient lieu de catégorie. */
export function libelleCategorie(categorie: Categorie, precision: string | null): string {
  if (categorie === 'autre' && precision && precision.trim() !== '') return precision.trim();
  return LIBELLES[categorie];
}

/** Paragraphes d'un texte : séparés par une ligne vide. Les retours Windows (formulaires) sont acceptés. */
export function paragraphesTexte(texte: string): string[] {
  return texte
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraphe) => paragraphe.trim())
    .filter((paragraphe) => paragraphe !== '');
}

/** Premier paragraphe, en une ligne, coupé entre deux mots au-delà de `longueur` caractères. */
export function extraitTexte(texte: string, longueur = EXTRAIT_LONGUEUR): string {
  const premier = (paragraphesTexte(texte)[0] ?? '').replace(/\s+/g, ' ');
  if (premier.length <= longueur) return premier;
  const coupe = premier.slice(0, longueur);
  const dernierEspace = coupe.lastIndexOf(' ');
  return `${(dernierEspace > 0 ? coupe.slice(0, dernierEspace) : coupe).trimEnd()}…`;
}

/**
 * Date d’actualité saisie (AAAA-MM-JJ) : réelle, c’est-à-dire qu’un 29 février 2027 ou un mois 13 est refusé.
 * Renvoie la date normalisée, ou null.
 */
export function parseDateActualite(saisie: string): string | null {
  const valeur = saisie.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur);
  if (!m) return null;
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(annee, mois - 1, jour));
  const reelle = date.getUTCFullYear() === annee && date.getUTCMonth() === mois - 1 && date.getUTCDate() === jour;
  return reelle ? valeur : null;
}

/**
 * Date d’actualité en toutes lettres : « 11 décembre 2026 ». Midi UTC : une date du calendrier ne change de jour
 * selon aucun fuseau.
 */
export function formaterDateActualite(date: string): string {
  return formaterDateLongue(new Date(`${date}T12:00:00Z`), 'UTC');
}
