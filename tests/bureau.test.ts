import { describe, it, expect } from 'vitest';
import {
  champDepuisLigne,
  champsChanged,
  parseCapacite,
  parseChamps,
  uniqueSlug,
  validerChamps,
  type ChampInput,
} from '@/lib/bureau';

const ID = '11111111-1111-4111-8111-111111111111';
const ID_NOM = '22222222-2222-4222-8222-222222222222';

/** Les trois champs par défaut, tels que le formulaire les envoie. */
function champsParDefaut(): Record<string, string> {
  return {
    'champs[0][cle]': 'prenom',
    'champs[0][libelle]': 'Prénom',
    'champs[1][cle]': 'nom',
    'champs[1][libelle]': 'Nom',
    'champs[2][cle]': 'courriel',
    'champs[2][libelle]': 'Courriel',
  };
}

function formulaire(entrees: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(entrees)) form.append(key, value);
  return form;
}

/** Une saisie valide de base, pour les tests de validation. */
const valide = (partielle: Partial<ChampInput>): ChampInput => ({
  id: null,
  cle: null,
  libelle: 'Niveau',
  type: 'text',
  obligatoire: false,
  aide: null,
  options: null,
  ordre: 0,
  ...partielle,
});

const parDefaut: ChampInput[] = [
  valide({ cle: 'prenom', libelle: 'Prénom', obligatoire: true }),
  valide({ cle: 'nom', libelle: 'Nom', obligatoire: true }),
  valide({ cle: 'courriel', libelle: 'Courriel', obligatoire: true }),
];

describe('parseChamps', () => {
  it('lit les options numérotées, dans leur ordre, et ignore les vides', () => {
    const form = formulaire({
      'champs[0][libelle]': 'Niveau',
      'champs[0][type]': 'choice',
      'champs[0][options][0]': 'Débutant',
      'champs[0][options][1]': '  ',
      'champs[0][options][2]': 'Avancé ',
      'champs[0][obligatoire]': 'on',
    });
    expect(parseChamps(form)).toEqual([
      {
        id: null,
        cle: null,
        libelle: 'Niveau',
        type: 'choice',
        obligatoire: true,
        aide: null,
        options: ['Débutant', 'Avancé'],
        ordre: 0,
      },
    ]);
  });

  it('lit les options d’un champ « cases à cocher » comme celles d’un choix', () => {
    const form = formulaire({
      'champs[0][libelle]': 'Outils',
      'champs[0][type]': 'multi',
      'champs[0][options][0]': 'Excel',
      'champs[0][options][1]': 'Word',
    });
    expect(parseChamps(form)[0]).toEqual(expect.objectContaining({ type: 'multi', options: ['Excel', 'Word'] }));
  });

  it('garde l’identifiant, la clé et le texte d’aide, sans options pour un champ non « choix »', () => {
    const form = formulaire({
      'champs[0][id]': ID,
      'champs[0][libelle]': 'Ville',
      'champs[0][type]': 'text',
      'champs[0][aide]': '  Ville de résidence ',
      'champs[0][options][0]': 'ignoré',
    });
    expect(parseChamps(form)[0]).toEqual(
      expect.objectContaining({ id: ID, libelle: 'Ville', type: 'text', aide: 'Ville de résidence', options: null }),
    );
  });

  it('un type inconnu est ramené à texte, une clé inconnue est ignorée', () => {
    const form = formulaire({ 'champs[0][libelle]': 'Nom de rue', 'champs[0][type]': 'inconnu', 'champs[0][cle]': 'autre' });
    expect(parseChamps(form)[0]).toEqual(expect.objectContaining({ type: 'text', cle: null }));
  });

  it('garde les lignes sans libellé, pour que la validation les refuse au lieu de les perdre', () => {
    const form = formulaire({ 'champs[0][libelle]': '   ', 'champs[0][type]': 'text' });
    expect(parseChamps(form)[0].libelle).toBe('');
  });
});

describe('validerChamps', () => {
  it('accepte les trois champs par défaut et une question, puis numérote l’ordre', () => {
    const r = validerChamps([...parDefaut, valide({ libelle: 'Ville', ordre: 9 })]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.champs.map((c) => c.ordre)).toEqual([0, 1, 2, 3]);
  });

  it('refuse un champ « choix » sans option valide', () => {
    expect(validerChamps([...parDefaut, valide({ type: 'choice', options: null })])).toEqual({ ok: false, raison: 'choix' });
    expect(validerChamps([...parDefaut, valide({ type: 'choice', options: [] })])).toEqual({ ok: false, raison: 'choix' });
  });

  it('refuse un champ « cases à cocher » sans option, comme un choix, et garde les options d’un champ valide', () => {
    expect(validerChamps([...parDefaut, valide({ type: 'multi', options: [] })])).toEqual({ ok: false, raison: 'choix' });
    const r = validerChamps([...parDefaut, valide({ type: 'multi', options: ['Excel', 'Word'] })]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.champs[3]).toEqual(expect.objectContaining({ type: 'multi', options: ['Excel', 'Word'] }));
  });

  it('refuse deux options identiques, sans tenir compte de la casse ni des accents', () => {
    expect(validerChamps([...parDefaut, valide({ type: 'choice', options: ['Débutant', 'debutant'] })])).toEqual({
      ok: false,
      raison: 'options',
    });
  });

  it('refuse un libellé vide ou trop long', () => {
    expect(validerChamps([...parDefaut, valide({ libelle: '' })])).toEqual({ ok: false, raison: 'libelle' });
    expect(validerChamps([...parDefaut, valide({ libelle: 'x'.repeat(201) })])).toEqual({ ok: false, raison: 'libelle' });
  });

  it('refuse un texte d’aide de plus de 500 caractères', () => {
    expect(validerChamps([...parDefaut, valide({ aide: 'x'.repeat(501) })])).toEqual({ ok: false, raison: 'aide' });
  });

  it('refuse une liste sans prénom, nom ou courriel, ou avec deux fois le même', () => {
    expect(validerChamps(parDefaut.slice(0, 2))).toEqual({ ok: false, raison: 'champs_defaut' });
    expect(validerChamps([...parDefaut, valide({ cle: 'nom', libelle: 'Nom bis' })])).toEqual({
      ok: false,
      raison: 'champs_defaut',
    });
  });

  it('impose nom et courriel obligatoires, et un champ par défaut de type texte', () => {
    const r = validerChamps([
      valide({ cle: 'prenom', libelle: 'Prénom', obligatoire: false }),
      valide({ cle: 'nom', libelle: 'Nom', obligatoire: false, type: 'choice', options: ['A'] }),
      valide({ cle: 'courriel', libelle: 'Courriel', obligatoire: false }),
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.champs.map((c) => [c.cle, c.type, c.obligatoire, c.options])).toEqual([
        ['prenom', 'text', false, null],
        ['nom', 'text', true, null],
        ['courriel', 'text', true, null],
      ]);
    }
  });

  it('refuse un identifiant de champ qui n’est pas un identifiant', () => {
    expect(validerChamps([...parDefaut, valide({ id: 'pas-un-uuid' })])).toEqual({ ok: false, raison: 'erreur' });
  });

  it('garde l’identifiant des champs existants', () => {
    const r = validerChamps([...parDefaut, valide({ id: ID_NOM, libelle: 'Ville' })]);
    expect(r.ok && r.champs[3].id).toBe(ID_NOM);
  });
});

describe('champDepuisLigne et champsChanged', () => {
  const base: ChampInput[] = [valide({ id: ID, libelle: 'Niveau', obligatoire: true, options: ['A', 'B'], type: 'choice' })];

  it('ne signale aucun changement pour une liste identique', () => {
    expect(champsChanged(base, [...base])).toBe(false);
  });

  it('une ligne enregistrée et la même saisie ne signalent aucun changement', () => {
    const avant = [
      champDepuisLigne({ id: ID, libelle: 'Niveau', type: 'choice', obligatoire: true, options: ['A', 'B'], ordre: 7, aide: null }, 0),
    ];
    expect(champsChanged(avant, base)).toBe(false);
  });

  it('signale un libellé modifié', () => {
    expect(champsChanged(base, [{ ...base[0], libelle: 'Niveau scolaire' }])).toBe(true);
  });

  it('signale un texte d’aide ajouté', () => {
    expect(champsChanged(base, [{ ...base[0], aide: 'Indiquez votre niveau' }])).toBe(true);
  });

  it('signale un champ ajouté ou un identifiant différent', () => {
    expect(champsChanged(base, [...base, valide({ libelle: 'Autre', ordre: 1 })])).toBe(true);
    expect(champsChanged(base, [{ ...base[0], id: ID_NOM }])).toBe(true);
  });
});

describe('parseCapacite', () => {
  it('une case vide signifie places illimitées', () => {
    expect(parseCapacite('')).toEqual({ ok: true, value: null });
  });

  it('accepte un nombre entier positif ou nul', () => {
    expect(parseCapacite('12')).toEqual({ ok: true, value: 12 });
    expect(parseCapacite('0')).toEqual({ ok: true, value: 0 });
  });

  it('refuse un nombre négatif ou un texte', () => {
    expect(parseCapacite('-1')).toEqual({ ok: false });
    expect(parseCapacite('douze')).toEqual({ ok: false });
  });
});

describe('uniqueSlug', () => {
  it('ajoute le suffixe à l’identifiant lisible du titre', () => {
    expect(uniqueSlug('Stage Ko Liggey', 'ab12')).toBe('stage-ko-liggey-ab12');
  });

  it('garde un identifiant même si le titre ne contient que des signes', () => {
    expect(uniqueSlug('!!!', 'ab12')).toBe('item-ab12');
  });
});

describe('formulaire d’édition : champs par défaut dans la saisie', () => {
  it('une saisie avec les trois champs par défaut est acceptée', () => {
    const form = formulaire({ ...champsParDefaut(), 'champs[0][type]': 'text' });
    expect(validerChamps(parseChamps(form)).ok).toBe(true);
  });
});
