import { describe, it, expect } from 'vitest';
import { idVideoYoutube, normaliserLienYoutube, urlIntegrationYoutube } from '@/lib/youtube';

const ID = 'dQw4w9WgXcQ';
const CANONIQUE = `https://www.youtube.com/watch?v=${ID}`;

describe('normaliserLienYoutube', () => {
  it('ramène un lien « watch » à sa forme canonique', () => {
    expect(normaliserLienYoutube(CANONIQUE)).toEqual({ ok: true, lien: CANONIQUE });
  });

  it('accepte youtu.be, le lien intégré, m.youtube.com et les paramètres supplémentaires', () => {
    for (const saisie of [
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?si=abcDEF123`,
      `https://www.youtube.com/embed/${ID}`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s`,
      `  ${CANONIQUE}  `,
    ]) {
      expect(normaliserLienYoutube(saisie), saisie).toEqual({ ok: true, lien: CANONIQUE });
    }
  });

  it('un champ vide ne donne aucun lien, sans erreur', () => {
    expect(normaliserLienYoutube('')).toEqual({ ok: true, lien: null });
    expect(normaliserLienYoutube('   ')).toEqual({ ok: true, lien: null });
  });

  it('refuse les liens non https, les autres sites et les liens sans vidéo valide', () => {
    for (const saisie of [
      `http://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com.example.invalid/watch?v=${ID}`,
      `https://evil.example/?https://youtu.be/${ID}`,
      'https://www.youtube.com/watch?v=court',
      `https://www.youtube.com/watch?v=${ID}!`,
      'https://www.youtube.com/playlist?list=PL1234567890',
      'https://www.youtube.com/watch',
      'https://youtu.be/',
      'javascript:alert(1)',
      'pas un lien',
    ]) {
      expect(normaliserLienYoutube(saisie), saisie).toEqual({ ok: false });
    }
  });
});

describe('idVideoYoutube', () => {
  it('lit l’identifiant d’un lien enregistré', () => {
    expect(idVideoYoutube(CANONIQUE)).toBe(ID);
  });

  it('ne donne rien pour une absence de lien ou un lien invalide', () => {
    expect(idVideoYoutube(null)).toBeNull();
    expect(idVideoYoutube('https://example.invalid/video')).toBeNull();
  });
});

describe('urlIntegrationYoutube', () => {
  it('construit le lien intégré sans lecture automatique', () => {
    const url = urlIntegrationYoutube(ID);
    expect(url).toBe(`https://www.youtube-nocookie.com/embed/${ID}`);
    expect(url).not.toContain('autoplay');
  });
});
