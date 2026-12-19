import { TYPES_AVEC_OPTIONS, type CleChamp, type FieldType, type FormField } from '@/lib/registration';

/**
 * Champs par défaut d’une formation : Prénom, Nom et Courriel sont toujours présents, une seule fois chacun.
 * Le bureau peut modifier leur libellé, leur texte d’aide et leur ordre. Nom et courriel restent obligatoires.
 */
export const CHAMPS_PAR_DEFAUT: ReadonlyArray<{ cle: CleChamp; libelle: string; obligatoire: boolean }> = [
  { cle: 'prenom', libelle: 'Prénom', obligatoire: true },
  { cle: 'nom', libelle: 'Nom', obligatoire: true },
  { cle: 'courriel', libelle: 'Courriel', obligatoire: true },
];

/** Champs par défaut qui restent obligatoires quoi que demande le bureau. */
export const OBLIGATOIRES_FIXES: ReadonlySet<CleChamp> = new Set<CleChamp>(['nom', 'courriel']);

/** Ce que contient une ligne de `champs_formulaire` (les colonnes `cle`, `aide` et `archive_le` viennent de la migration 0010). */
export interface ChampRowDb {
  id: string;
  cle?: string | null;
  libelle: string;
  type: string;
  obligatoire: boolean;
  options: string[] | null;
  aide?: string | null;
  ordre: number;
  archive_le?: string | null;
}

/** Un champ tel que le bureau le voit et le modifie. `id` est absent pour un champ pas encore enregistré. */
export interface ChampConfig {
  id: string | null;
  cle: CleChamp | null;
  libelle: string;
  type: FieldType;
  obligatoire: boolean;
  aide: string;
  options: string[];
}

export function normaliserLibelle(libelle: string): string {
  return libelle
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Libellés qui répètent un champ par défaut (comparés sans accents, casse ni espaces). */
const LIBELLES_DOUBLONS = new Set([
  'prenom',
  'prenoms',
  'nom',
  'nom complet',
  'courriel',
  'e-mail',
  'email',
  'adresse courriel',
  'adresse e-mail',
  'adresse email',
]);

export function estDoublonStandard(libelle: string): boolean {
  return LIBELLES_DOUBLONS.has(normaliserLibelle(libelle));
}

/**
 * Retire les questions personnalisées qui répètent un champ par défaut : elles ne sont ni affichées ni validées.
 * Même règle pour le formulaire public et pour la validation de l’envoi. Les réponses déjà reçues ne sont pas touchées.
 */
export function retirerDoublons<T extends { label: string; cle?: CleChamp }>(champs: T[]): T[] {
  return champs.filter((champ) => champ.cle !== undefined || !estDoublonStandard(champ.label));
}

function depuisLigne(row: ChampRowDb, cle: CleChamp | null): ChampConfig {
  return {
    id: row.id,
    cle,
    libelle: row.libelle,
    type: row.type as FieldType,
    obligatoire: cle !== null && OBLIGATOIRES_FIXES.has(cle) ? true : row.obligatoire,
    aide: row.aide ?? '',
    options: row.options ?? [],
  };
}

/**
 * Configuration complète d’une formation, dans l’ordre d’affichage.
 * Les champs archivés sont exclus. Un champ par défaut absent de la base (formation jamais enregistrée,
 * ou migration 0010 pas encore appliquée) prend sa valeur par défaut, placée avant les autres champs.
 */
export function configurationChamps(rows: ChampRowDb[]): ChampConfig[] {
  const actives = rows.filter((row) => !row.archive_le);
  const parCle = new Map<string, ChampRowDb>();
  for (const row of actives) if (row.cle) parCle.set(row.cle, row);

  const ordonnes: { ordre: number; champ: ChampConfig }[] = CHAMPS_PAR_DEFAUT.map((defaut, index) => {
    const row = parCle.get(defaut.cle);
    if (row) return { ordre: row.ordre, champ: depuisLigne(row, defaut.cle) };
    return {
      ordre: index - CHAMPS_PAR_DEFAUT.length,
      champ: { id: null, cle: defaut.cle, libelle: defaut.libelle, type: 'text', obligatoire: defaut.obligatoire, aide: '', options: [] },
    };
  });
  for (const row of actives) if (!row.cle) ordonnes.push({ ordre: row.ordre, champ: depuisLigne(row, null) });

  return ordonnes.sort((a, b) => a.ordre - b.ordre).map((item) => item.champ);
}

/** Les champs tels que le formulaire public les affiche et les valide. */
export function champsFormulaire(config: ChampConfig[]): FormField[] {
  return config.map((champ) => ({
    id: champ.cle ?? champ.id ?? '',
    label: champ.libelle,
    type: champ.type,
    required: champ.obligatoire,
    options: TYPES_AVEC_OPTIONS.has(champ.type) ? champ.options : undefined,
    aide: champ.aide || undefined,
    cle: champ.cle ?? undefined,
  }));
}
