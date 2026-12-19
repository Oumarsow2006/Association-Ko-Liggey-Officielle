import { describe, it, expect } from 'vitest';
import {
  extraitTexte,
  formaterDateActualite,
  libelleCategorie,
  parseCategorie,
  parseDateActualite,
  paragraphesTexte,
  precisionPour,
} from '@/lib/actualites';

describe('catégories des actualités et réalisations', () => {
  it('accepte les quatre catégories connues', () => {
    expect(parseCategorie('annonce')).toBe('annonce');
    expect(parseCategorie('activite')).toBe('activite');
    expect(parseCategorie('formation_terminee')).toBe('formation_terminee');
    expect(parseCategorie('autre')).toBe('autre');
  });

  it('refuse une catégorie inconnue ou vide', () => {
    expect(parseCategorie('sport')).toBeNull();
    expect(parseCategorie('')).toBeNull();
  });

  it('donne un libellé en français pour chaque catégorie', () => {
    expect(libelleCategorie('annonce', null)).toBe('Annonce');
    expect(libelleCategorie('activite', null)).toBe('Activité réalisée');
    expect(libelleCategorie('formation_terminee', null)).toBe('Formation terminée');
    expect(libelleCategorie('autre', null)).toBe('Autre réalisation');
  });
});

describe('précision de « Autre réalisation »', () => {
  it('ne garde aucune précision pour les autres catégories', () => {
    expect(precisionPour('annonce', 'Saisie restée dans le formulaire')).toEqual({ precision: null });
  });

  it('garde la précision saisie, sans espaces autour', () => {
    expect(precisionPour('autre', '  Atelier de quartier  ')).toEqual({ precision: 'Atelier de quartier' });
  });

  it('refuse une précision vide ou faite d’espaces', () => {
    expect(precisionPour('autre', '')).toEqual({ erreur: 'categorie_precision' });
    expect(precisionPour('autre', '   ')).toEqual({ erreur: 'categorie_precision' });
  });

  it('accepte 80 caractères et refuse 81', () => {
    expect(precisionPour('autre', 'a'.repeat(80))).toEqual({ precision: 'a'.repeat(80) });
    expect(precisionPour('autre', 'a'.repeat(81))).toEqual({ erreur: 'categorie_precision' });
  });

  it('compte les caractères comme la base de données, pas les unités de code', () => {
    const emojis = '😀'.repeat(80);
    expect(precisionPour('autre', emojis)).toEqual({ precision: emojis });
  });

  it('affiche la précision comme catégorie, et « Autre réalisation » sans précision', () => {
    expect(libelleCategorie('autre', 'Atelier de quartier')).toBe('Atelier de quartier');
    expect(libelleCategorie('autre', null)).toBe('Autre réalisation');
    expect(libelleCategorie('activite', 'ignorée')).toBe('Activité réalisée');
  });
});

describe('texte d’une publication', () => {
  it('découpe le texte en paragraphes sur les lignes vides, y compris avec retours Windows', () => {
    expect(paragraphesTexte('Premier.\r\n\r\nSecond.\r\nSuite.\r\n\r\n\r\nTroisième.')).toEqual([
      'Premier.',
      'Second.\nSuite.',
      'Troisième.',
    ]);
  });

  it('ignore les paragraphes vides', () => {
    expect(paragraphesTexte('  \n\n  ')).toEqual([]);
    expect(paragraphesTexte('Seul.')).toEqual(['Seul.']);
  });

  it('donne le premier paragraphe comme extrait, en entier s’il est court', () => {
    expect(extraitTexte('Court.\n\nLe reste du texte.')).toBe('Court.');
    expect(extraitTexte('')).toBe('');
  });

  it('coupe un extrait trop long entre deux mots, avec des points de suspension', () => {
    const extrait = extraitTexte('mot '.repeat(100).trim(), 50);
    expect(extrait.endsWith('…')).toBe(true);
    expect(extrait.length).toBeLessThanOrEqual(51);
    expect(extrait.slice(0, -1).split(' ').every((mot) => mot === 'mot')).toBe(true);
  });

  it('lit une date d’actualité saisie : AAAA-MM-JJ, réelle, sinon refusée', () => {
    expect(parseDateActualite('2026-12-11')).toBe('2026-12-11');
    expect(parseDateActualite(' 2028-02-29 ')).toBe('2028-02-29');
    expect(parseDateActualite('2027-02-29')).toBeNull();
    expect(parseDateActualite('2026-13-01')).toBeNull();
    expect(parseDateActualite('11/12/2026')).toBeNull();
    expect(parseDateActualite('')).toBeNull();
  });

  it('affiche la date d’actualité en toutes lettres, sans la décaler d’un jour selon le fuseau', () => {
    expect(formaterDateActualite('2026-12-11')).toBe('11 décembre 2026');
    expect(formaterDateActualite('2027-01-01')).toBe('1 janvier 2027');
  });
});
