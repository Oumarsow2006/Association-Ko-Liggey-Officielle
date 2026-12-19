import { describe, it, expect } from 'vitest';
import { champsFormulaire, configurationChamps, estDoublonStandard, retirerDoublons, type ChampRowDb } from '@/lib/champs';
import type { FormField } from '@/lib/registration';

const ligne = (partielle: Partial<ChampRowDb> & { id: string }): ChampRowDb => ({
  libelle: 'Question',
  type: 'text',
  obligatoire: false,
  options: null,
  ordre: 0,
  ...partielle,
});

describe('estDoublonStandard', () => {
  it('reconnaît prénom, nom et courriel, avec leurs variantes, sans casse ni accents', () => {
    for (const libelle of ['Nom', ' NOM complet ', 'Prenom', 'Prénom', 'Adresse e-mail', 'Adresse courriel', 'Email']) {
      expect(estDoublonStandard(libelle)).toBe(true);
    }
  });

  it('laisse passer une question qui apporte une information distincte', () => {
    expect(estDoublonStandard('Niveau scolaire')).toBe(false);
    expect(estDoublonStandard('Nom de l’entreprise')).toBe(false);
  });
});

describe('configurationChamps', () => {
  it('sans aucune ligne (formation jamais enregistrée, ou migration 0010 absente) : prénom, nom, courriel en tête', () => {
    const config = configurationChamps([]);
    expect(config.map((c) => [c.cle, c.libelle, c.obligatoire, c.id])).toEqual([
      ['prenom', 'Prénom', true, null],
      ['nom', 'Nom', true, null],
      ['courriel', 'Courriel', true, null],
    ]);
  });

  it('garde les questions personnalisées après les champs par défaut, dans leur ordre', () => {
    const config = configurationChamps([
      ligne({ id: 'q1', libelle: 'Ville', ordre: 0 }),
      ligne({ id: 'd1', cle: 'prenom', libelle: 'Prénom', ordre: 1 }),
      ligne({ id: 'd2', cle: 'nom', libelle: 'Nom', ordre: 2 }),
      ligne({ id: 'd3', cle: 'courriel', libelle: 'Courriel', ordre: 3 }),
    ]);
    expect(config.map((c) => c.libelle)).toEqual(['Ville', 'Prénom', 'Nom', 'Courriel']);
  });

  it('suit l’ordre choisi par le bureau, champs par défaut compris', () => {
    const config = configurationChamps([
      ligne({ id: 'd1', cle: 'prenom', libelle: 'Prénom', ordre: 2 }),
      ligne({ id: 'd2', cle: 'nom', libelle: 'Nom', ordre: 0 }),
      ligne({ id: 'd3', cle: 'courriel', libelle: 'Courriel', ordre: 1 }),
    ]);
    expect(config.map((c) => c.cle)).toEqual(['nom', 'courriel', 'prenom']);
  });

  it('nom et courriel restent obligatoires, même si la ligne dit le contraire ; le prénom suit la ligne', () => {
    const config = configurationChamps([
      ligne({ id: 'd1', cle: 'prenom', libelle: 'Prénom', obligatoire: false, ordre: 0 }),
      ligne({ id: 'd2', cle: 'nom', libelle: 'Nom', obligatoire: false, ordre: 1 }),
      ligne({ id: 'd3', cle: 'courriel', libelle: 'Courriel', obligatoire: false, ordre: 2 }),
    ]);
    expect(config.map((c) => [c.cle, c.obligatoire])).toEqual([
      ['prenom', false],
      ['nom', true],
      ['courriel', true],
    ]);
  });

  it('exclut les champs archivés, mais garde leur identifiant pour les anciennes réponses', () => {
    const config = configurationChamps([
      ligne({ id: 'old', libelle: 'Ancienne question', archive_le: '2026-12-11T10:00:00Z', ordre: 0 }),
      ligne({ id: 'd1', cle: 'prenom', libelle: 'Prénom', ordre: 1 }),
      ligne({ id: 'd2', cle: 'nom', libelle: 'Nom', ordre: 2 }),
      ligne({ id: 'd3', cle: 'courriel', libelle: 'Courriel', ordre: 3 }),
    ]);
    expect(config.map((c) => c.libelle)).not.toContain('Ancienne question');
    expect(config).toHaveLength(3);
  });

  it('une colonne absente (avant la migration) est traitée comme un champ personnalisé', () => {
    const config = configurationChamps([ligne({ id: 'q1', libelle: 'Niveau', options: ['A', 'B'], ordre: 0 })]);
    expect(config[3]).toEqual(expect.objectContaining({ id: 'q1', cle: null, libelle: 'Niveau', options: ['A', 'B'] }));
  });
});

describe('champsFormulaire et retirerDoublons', () => {
  it('un champ personnalisé qui répète « Prenom » est gardé en base mais retiré de l’affichage et de la validation', () => {
    const fields = champsFormulaire(
      configurationChamps([
        ligne({ id: 'd1', cle: 'prenom', libelle: 'Prénom', ordre: 0 }),
        ligne({ id: 'd2', cle: 'nom', libelle: 'Nom', ordre: 1 }),
        ligne({ id: 'd3', cle: 'courriel', libelle: 'Courriel', ordre: 2 }),
        ligne({ id: 'x', libelle: 'Prenom', ordre: 3 }),
        ligne({ id: 'y', libelle: 'Ville', ordre: 4 }),
      ]),
    );
    expect(retirerDoublons(fields).map((f) => f.label)).toEqual(['Prénom', 'Nom', 'Courriel', 'Ville']);
  });

  it('expose la clé stable des champs par défaut et le texte d’aide, sans options pour un champ texte', () => {
    const config = configurationChamps([
      ligne({ id: 'd1', cle: 'prenom', libelle: 'Prénom', obligatoire: true, aide: 'Comme sur votre carte', ordre: 0 }),
      ligne({ id: 'd2', cle: 'nom', libelle: 'Nom', ordre: 1 }),
      ligne({ id: 'd3', cle: 'courriel', libelle: 'Courriel', ordre: 2 }),
    ]);
    const [prenom, nom]: FormField[] = champsFormulaire(config);
    expect(prenom).toEqual({
      id: 'prenom',
      label: 'Prénom',
      type: 'text',
      required: true,
      options: undefined,
      aide: 'Comme sur votre carte',
      cle: 'prenom',
    });
    expect(nom.aide).toBeUndefined();
  });

  it('des cases à cocher gardent leurs options, comme un choix', () => {
    const fields = champsFormulaire(
      configurationChamps([ligne({ id: 'm', libelle: 'Outils', type: 'multi', options: ['Excel', 'Word'], ordre: 0 })]),
    );
    expect(fields.find((f) => f.label === 'Outils')).toEqual(
      expect.objectContaining({ id: 'm', type: 'multi', options: ['Excel', 'Word'] }),
    );
  });

  it('un choix garde ses options enregistrées, dans leur ordre', () => {
    const fields = champsFormulaire(
      configurationChamps([
        ligne({ id: 'c', libelle: 'Niveau', type: 'choice', options: ['Débutant', 'Avancé'], ordre: 0 }),
      ]),
    );
    expect(fields.find((f) => f.label === 'Niveau')).toEqual(
      expect.objectContaining({ id: 'c', type: 'choice', options: ['Débutant', 'Avancé'] }),
    );
  });
});
