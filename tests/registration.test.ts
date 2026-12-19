import { describe, it, expect } from 'vitest';
import { validateRegistration, validateEmail, MAX_TEXT_LENGTH, type FormField } from '@/lib/registration';

describe('validateEmail', () => {
  it('accepte une adresse ordinaire', () => {
    expect(validateEmail('prenom.nom@exemple.fr')).toBe(true);
  });

  it('refuse une adresse sans arobase', () => {
    expect(validateEmail('sansarobase.exemple.fr')).toBe(false);
  });

  it('refuse un domaine sans point', () => {
    expect(validateEmail('a@b')).toBe(false);
  });

  it('refuse un espace au milieu de l’adresse', () => {
    expect(validateEmail('prenom nom@exemple.fr')).toBe(false);
  });

  // Ces caractères changeraient le sens d'un lien mailto: (destinataire en copie, objet) quand le bureau clique.
  it.each(['victime?cc=attaquant@evil.example', 'a?subject=Bonjour@b.fr', 'a&b@exemple.fr', 'a=b@exemple.fr', 'a/b@exemple.fr'])(
    'refuse « %s », qui pourrait ajouter des paramètres au lien mailto:',
    (adresse) => {
      expect(validateEmail(adresse)).toBe(false);
    },
  );
});

const fields: FormField[] = [
  { id: 'nom', label: 'Nom', type: 'text', required: true },
  { id: 'naissance', label: 'Date de naissance', type: 'date', required: false },
  { id: 'niveau', label: 'Niveau', type: 'choice', required: true, options: ['Débutant', 'Avancé'] },
  { id: 'rgpd', label: "J'accepte", type: 'checkbox', required: true },
];

const valid = { nom: "Zoé d'Ange", naissance: '2001-05-14', niveau: 'Débutant', rgpd: true };

describe('validateRegistration', () => {
  it('accepte une saisie valide et conserve accents et apostrophes', () => {
    expect(validateRegistration(fields, valid)).toEqual({
      ok: true,
      data: { nom: "Zoé d'Ange", naissance: '2001-05-14', niveau: 'Débutant', rgpd: true },
    });
  });

  it('signale un champ obligatoire vide', () => {
    const r = validateRegistration(fields, { ...valid, nom: '   ' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveProperty('nom');
  });

  it('ne signale pas un champ facultatif vide', () => {
    const r = validateRegistration(fields, { ...valid, naissance: '' });
    expect(r.ok).toBe(true);
  });

  it('refuse une date impossible', () => {
    const r = validateRegistration(fields, { ...valid, naissance: '2026-02-30' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveProperty('naissance');
  });

  it('refuse un texte de plus de MAX_TEXT_LENGTH caractères', () => {
    const r = validateRegistration(fields, { ...valid, nom: 'a'.repeat(MAX_TEXT_LENGTH + 1) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveProperty('nom');
  });

  it('refuse un choix hors de la liste', () => {
    const r = validateRegistration(fields, { ...valid, niveau: 'Expert' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveProperty('niveau');
  });

  it('exige une case obligatoire cochée', () => {
    const r = validateRegistration(fields, { ...valid, rgpd: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveProperty('rgpd');
  });

  it('renvoie les valeurs saisies quand la saisie est refusée', () => {
    const r = validateRegistration(fields, { ...valid, nom: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.values).toMatchObject({ niveau: 'Débutant', naissance: '2001-05-14' });
  });
});

const cases: FormField[] = [
  { id: 'outils', label: 'Outils', type: 'multi', required: true, options: ['Excel', 'Word', 'Python'] },
  { id: 'langues', label: 'Langues', type: 'multi', required: false, options: ['Français', 'Anglais'] },
];

describe('validateRegistration : cases à cocher (plusieurs réponses)', () => {
  it('enregistre les cases cochées dans l’ordre des options', () => {
    expect(validateRegistration(cases, { outils: ['Python', 'Excel'] })).toEqual({ ok: true, data: { outils: ['Excel', 'Python'] } });
  });

  it('accepte une seule case, transmise comme texte', () => {
    expect(validateRegistration(cases, { outils: 'Word' })).toEqual({ ok: true, data: { outils: ['Word'] } });
  });

  it('ignore les doublons et les valeurs vides', () => {
    expect(validateRegistration(cases, { outils: ['Word', 'Word', ' '] })).toEqual({ ok: true, data: { outils: ['Word'] } });
  });

  it('exige au moins une case quand le champ est obligatoire', () => {
    const r = validateRegistration(cases, { outils: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveProperty('outils');
  });

  it('ne signale pas un champ facultatif sans case cochée', () => {
    expect(validateRegistration(cases, { outils: ['Excel'], langues: [] })).toEqual({ ok: true, data: { outils: ['Excel'] } });
  });

  it('refuse une valeur qui n’est pas une option de la liste', () => {
    const r = validateRegistration(cases, { outils: ['Excel', 'Java'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.outils).toBe('Choix invalide.');
  });

  it('refuse toute case cochée quand la liste d’options est vide', () => {
    const sansOption: FormField[] = [{ id: 'x', label: 'X', type: 'multi', required: false, options: [] }];
    expect(validateRegistration(sansOption, { x: ['A'] }).ok).toBe(false);
  });

  it('renvoie les cases cochées pour réafficher une saisie refusée', () => {
    const r = validateRegistration(cases, { outils: ['Word'], langues: ['Chinois'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.values).toMatchObject({ outils: ['Word'] });
  });
});

