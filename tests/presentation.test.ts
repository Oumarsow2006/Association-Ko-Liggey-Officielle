import { describe, it, expect } from 'vitest';
import { LEGENDE_MAX, TEXTE_ALTERNATIF_MAX, texteFacultatif } from '@/lib/photos';
import { comparerAgenda, jourMoisAnnee } from '@/lib/calendrier';

describe('texte facultatif d’une photo', () => {
  it('un texte vide ou blanc est enregistré comme absent (null), jamais comme chaîne vide', () => {
    expect(texteFacultatif('', LEGENDE_MAX)).toEqual({ valeur: null });
    expect(texteFacultatif('   ', LEGENDE_MAX)).toEqual({ valeur: null });
  });

  it('un texte est enregistré sans espaces autour', () => {
    expect(texteFacultatif('  Le groupe au départ  ', LEGENDE_MAX)).toEqual({ valeur: 'Le groupe au départ' });
  });

  it('compte les caractères et non les octets : la longueur maximale passe, un de plus est refusé', () => {
    expect(texteFacultatif('é'.repeat(LEGENDE_MAX), LEGENDE_MAX)).toEqual({ valeur: 'é'.repeat(LEGENDE_MAX) });
    expect(texteFacultatif('é'.repeat(LEGENDE_MAX + 1), LEGENDE_MAX)).toEqual({ trop_long: true });
  });

  it('le texte alternatif garde sa limite de 300 caractères', () => {
    expect(texteFacultatif('a'.repeat(TEXTE_ALTERNATIF_MAX), TEXTE_ALTERNATIF_MAX)).toEqual({
      valeur: 'a'.repeat(TEXTE_ALTERNATIF_MAX),
    });
    expect(texteFacultatif('a'.repeat(TEXTE_ALTERNATIF_MAX + 1), TEXTE_ALTERNATIF_MAX)).toEqual({ trop_long: true });
  });
});

describe('jour, mois et année d’un instant', () => {
  // 23 h 30 UTC le 14 mars : c’est déjà le 15 à Paris (UTC+1 en mars 2027).
  const instant = new Date('2027-03-14T23:30:00Z');

  it('donne le jour et le mois en français, dans le fuseau du site', () => {
    expect(jourMoisAnnee(instant, 'Europe/Paris')).toEqual({ jour: '15', mois: 'mars', annee: '2027' });
  });

  it('dans un autre fuseau, la même date peut changer de jour', () => {
    expect(jourMoisAnnee(instant, 'UTC')).toEqual({ jour: '14', mois: 'mars', annee: '2027' });
  });
});

describe('ordre de l’agenda des formations', () => {
  const aujourdhui = '2027-03-10';
  const formation = (date_debut: string | null) => ({ date_debut });

  it('les formations à venir d’abord, de la plus proche à la plus lointaine', () => {
    const liste = [formation('2027-05-01'), formation('2027-03-20'), formation('2027-03-10')];
    expect([...liste].sort((a, b) => comparerAgenda(a, b, aujourdhui))).toEqual([
      formation('2027-03-10'),
      formation('2027-03-20'),
      formation('2027-05-01'),
    ]);
  });

  it('les formations passées ensuite, de la plus récente à la plus ancienne', () => {
    const liste = [formation('2026-12-01'), formation('2027-01-05'), formation('2027-03-20')];
    expect([...liste].sort((a, b) => comparerAgenda(a, b, aujourdhui))).toEqual([
      formation('2027-03-20'),
      formation('2027-01-05'),
      formation('2026-12-01'),
    ]);
  });

  it('une formation sans date vient après les formations à venir datées, et avant les passées', () => {
    const liste = [formation('2027-01-05'), formation(null), formation('2027-03-20')];
    expect([...liste].sort((a, b) => comparerAgenda(a, b, aujourdhui))).toEqual([
      formation('2027-03-20'),
      formation(null),
      formation('2027-01-05'),
    ]);
  });
});
