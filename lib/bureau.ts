import type { SessionClient } from '@/lib/supabase/server';
import { normaliserLibelle, OBLIGATOIRES_FIXES, type ChampRowDb } from '@/lib/champs';
import { TYPES_AVEC_OPTIONS, type CleChamp, type FieldType } from '@/lib/registration';
import { slugify } from '@/lib/slug';

/** Un champ tel qu’il est enregistré par `enregistrer_formation`. */
export interface ChampInput {
  /** Identifiant du champ existant, null pour un champ nouveau. */
  id: string | null;
  /** Champ par défaut (prénom, nom, courriel), sinon null. */
  cle: CleChamp | null;
  libelle: string;
  type: FieldType;
  obligatoire: boolean;
  aide: string | null;
  /** Options d’un champ « choix », sinon null. */
  options: string[] | null;
  ordre: number;
}

export const LIBELLE_MAX = 200;
export const AIDE_MAX = 500;
export const OPTION_MAX = 200;

const TYPES: FieldType[] = ['text', 'choice', 'multi', 'checkbox', 'date'];
const CLES: CleChamp[] = ['prenom', 'nom', 'courriel'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lit les champs du formulaire d’édition :
 * `champs[<n>][libelle | type | obligatoire | aide | id | cle]` et `champs[<n>][options][<k>]` (une option par ligne).
 * Les lignes sont gardées dans leur ordre ; leur validité est vérifiée par `validerChamps`.
 */
export function parseChamps(formData: FormData): ChampInput[] {
  const lignes = new Map<number, { champ: Record<string, string>; options: Map<number, string> }>();
  const ligne = (index: number) => {
    let entree = lignes.get(index);
    if (!entree) {
      entree = { champ: {}, options: new Map() };
      lignes.set(index, entree);
    }
    return entree;
  };

  for (const [key, value] of formData.entries()) {
    if (typeof value !== 'string') continue;
    const option = /^champs\[(\d+)\]\[options\]\[(\d+)\]$/.exec(key);
    if (option) {
      ligne(Number(option[1])).options.set(Number(option[2]), value);
      continue;
    }
    const champ = /^champs\[(\d+)\]\[(\w+)\]$/.exec(key);
    if (champ) ligne(Number(champ[1])).champ[champ[2]] = value;
  }

  const champs: ChampInput[] = [];
  for (const index of [...lignes.keys()].sort((a, b) => a - b)) {
    const entree = lignes.get(index);
    if (!entree) continue;
    const { champ, options } = entree;
    const type: FieldType = (TYPES as string[]).includes(champ.type) ? (champ.type as FieldType) : 'text';
    const cle = (CLES as string[]).includes(champ.cle) ? (champ.cle as CleChamp) : null;
    const aide = (champ.aide ?? '').trim();
    const liste = [...options.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, valeur]) => valeur.trim())
      .filter((valeur) => valeur !== '');
    champs.push({
      id: (champ.id ?? '').trim() === '' ? null : (champ.id ?? '').trim(),
      cle,
      libelle: (champ.libelle ?? '').trim(),
      type,
      obligatoire: champ.obligatoire === 'on',
      aide: aide === '' ? null : aide,
      options: TYPES_AVEC_OPTIONS.has(type) ? liste : null,
      ordre: champs.length,
    });
  }
  return champs;
}

export type ValidationChamps = { ok: true; champs: ChampInput[] } | { ok: false; raison: string };

/**
 * Vérifie la liste avant tout enregistrement. Renvoie une raison (clé de message) au premier défaut.
 * Les champs par défaut gardent leur type « texte » ; nom et courriel restent obligatoires quoi que demande le formulaire.
 */
export function validerChamps(saisis: ChampInput[]): ValidationChamps {
  const champs: ChampInput[] = [];
  for (const saisi of saisis) {
    if (saisi.id !== null && !UUID.test(saisi.id)) return { ok: false, raison: 'erreur' };
    if (saisi.libelle === '' || saisi.libelle.length > LIBELLE_MAX) return { ok: false, raison: 'libelle' };
    if (saisi.aide !== null && saisi.aide.length > AIDE_MAX) return { ok: false, raison: 'aide' };

    const type: FieldType = saisi.cle !== null ? 'text' : saisi.type;
    const obligatoire = saisi.cle !== null && OBLIGATOIRES_FIXES.has(saisi.cle) ? true : saisi.obligatoire;
    let options: string[] | null = null;
    if (TYPES_AVEC_OPTIONS.has(type)) {
      const liste = saisi.options ?? [];
      if (liste.length === 0) return { ok: false, raison: 'choix' };
      if (liste.some((option) => option.length > OPTION_MAX)) return { ok: false, raison: 'options' };
      const normalisees = liste.map(normaliserLibelle);
      if (new Set(normalisees).size !== normalisees.length) return { ok: false, raison: 'options' };
      options = liste;
    }
    champs.push({ ...saisi, type, obligatoire, options });
  }

  for (const cle of CLES) {
    if (champs.filter((champ) => champ.cle === cle).length !== 1) return { ok: false, raison: 'champs_defaut' };
  }
  return { ok: true, champs: champs.map((champ, ordre) => ({ ...champ, ordre })) };
}

/** Un champ enregistré, vu comme une saisie : sert à détecter un changement. */
export function champDepuisLigne(row: ChampRowDb, ordre: number): ChampInput {
  return {
    id: row.id,
    cle: (row.cle ?? null) as CleChamp | null,
    libelle: row.libelle,
    type: row.type as FieldType,
    obligatoire: row.obligatoire,
    aide: row.aide ?? null,
    options: row.options ?? null,
    ordre,
  };
}

/** Vrai si la liste des champs a changé : dans ce cas la version du formulaire est augmentée. */
export function champsChanged(before: ChampInput[], after: ChampInput[]): boolean {
  const normalise = (liste: ChampInput[]) =>
    JSON.stringify(liste.map((c) => [c.id, c.cle, c.libelle, c.type, c.obligatoire, c.options, c.aide, c.ordre]));
  return normalise(before) !== normalise(after);
}

/**
 * La migration 0010 (colonnes `cle`, `aide`, `archive_le`) est-elle appliquée sur la base lue par la session ?
 * Sans elle, la liste ne peut pas être enregistrée sans perdre les champs par défaut : l’enregistrement est refusé.
 */
export async function schemaChampsEvolue(supabase: SessionClient): Promise<'ok' | 'absent' | 'erreur'> {
  const { error } = await supabase.from('champs_formulaire').select('cle, aide, archive_le').limit(1);
  if (!error) return 'ok';
  return error.code === '42703' || /does not exist/i.test(error.message) ? 'absent' : 'erreur';
}

/** Capacité saisie : vide = places illimitées ; sinon un entier positif ou nul. */
export function parseCapacite(text: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  return { ok: true, value: Number(trimmed) };
}

/** Identifiant d'URL lisible, rendu unique par un suffixe court. */
export function uniqueSlug(title: string, suffix: string): string {
  return `${slugify(title) || 'item'}-${suffix}`;
}
