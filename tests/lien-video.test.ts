import { describe, it, expect } from 'vitest';
import { LIEN_VIDEO_MAX, libelleLienVideo, lienVideoAffichable, normaliserLienVideo } from '@/lib/lien-video';

describe('lien vidéo d’une actualité : saisie du bureau', () => {
  it('vide donne « pas de vidéo », sans erreur', () => {
    expect(normaliserLienVideo('')).toEqual({ ok: true, lien: null });
    expect(normaliserLienVideo('   ')).toEqual({ ok: true, lien: null });
  });

  it('accepte un lien https vers une publication, sans espaces autour', () => {
    expect(normaliserLienVideo('  https://www.instagram.com/reel/ABC123/  ')).toEqual({
      ok: true,
      lien: 'https://www.instagram.com/reel/ABC123/',
    });
  });

  it('accepte une autre adresse https quand la plateforme n’est pas reconnue', () => {
    expect(normaliserLienVideo('https://exemple.org/videos/42')).toEqual({ ok: true, lien: 'https://exemple.org/videos/42' });
  });

  it('refuse http, sans protocole, et tout ce qui n’est pas une adresse', () => {
    for (const saisie of [
      'http://www.instagram.com/p/ABC/',
      'www.instagram.com/p/ABC/',
      'javascript:alert(1)',
      'voir la vidéo de vendredi',
    ]) {
      expect(normaliserLienVideo(saisie)).toEqual({ ok: false });
    }
  });

  it('refuse les liens YouTube : ils ne concernent que les formations', () => {
    for (const saisie of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
    ]) {
      expect(normaliserLienVideo(saisie)).toEqual({ ok: false });
    }
  });

  it('refuse un lien qui n’est qu’une racine de site, donc souvent un profil ou rien', () => {
    expect(normaliserLienVideo('https://www.instagram.com/')).toEqual({ ok: false });
    expect(normaliserLienVideo('https://www.instagram.com')).toEqual({ ok: false });
  });

  it('refuse les identifiants dans l’adresse, les ports, les adresses IP et les espaces', () => {
    expect(normaliserLienVideo('https://bureau:secret@www.instagram.com/p/ABC/')).toEqual({ ok: false });
    expect(normaliserLienVideo('https://www.instagram.com:8443/p/ABC/')).toEqual({ ok: false });
    expect(normaliserLienVideo('https://192.168.0.1/video/1')).toEqual({ ok: false });
    expect(normaliserLienVideo('https://www.instagram.com/p/AB C/')).toEqual({ ok: false });
  });

  it(`refuse une adresse de plus de ${LIEN_VIDEO_MAX} caractères`, () => {
    const longue = `https://exemple.org/${'a'.repeat(LIEN_VIDEO_MAX)}`;
    expect(normaliserLienVideo(longue)).toEqual({ ok: false });
  });
});

describe('lien vidéo d’une actualité : libellé du bouton', () => {
  it('nomme la plateforme quand elle est reconnue', () => {
    expect(libelleLienVideo('https://www.instagram.com/reel/ABC123/')).toBe('Voir la vidéo sur Instagram');
    expect(libelleLienVideo('https://instagr.am/p/ABC/')).toBe('Voir la vidéo sur Instagram');
    expect(libelleLienVideo('https://www.facebook.com/page/videos/123/')).toBe('Voir la vidéo sur Facebook');
    expect(libelleLienVideo('https://m.facebook.com/watch/?v=123')).toBe('Voir la vidéo sur Facebook');
    expect(libelleLienVideo('https://fb.watch/abc123/')).toBe('Voir la vidéo sur Facebook');
    expect(libelleLienVideo('https://www.tiktok.com/@compte/video/123')).toBe('Voir la vidéo sur TikTok');
    expect(libelleLienVideo('https://x.com/compte/status/123')).toBe('Voir la vidéo sur X');
  });

  it('reste générique quand la plateforme n’est pas reconnue, et ne se trompe pas sur un nom voisin', () => {
    expect(libelleLienVideo('https://exemple.org/videos/42')).toBe('Voir la vidéo sur le réseau social');
    expect(libelleLienVideo('https://evilinstagram.com/p/ABC/')).toBe('Voir la vidéo sur le réseau social');
  });
});

describe('lien vidéo d’une actualité : affichage public', () => {
  it('n’affiche que les liens valides : rien quand le champ est vide ou dépasse les règles', () => {
    expect(lienVideoAffichable(null)).toBeNull();
    expect(lienVideoAffichable('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(lienVideoAffichable('http://www.instagram.com/p/ABC/')).toBeNull();
    expect(lienVideoAffichable('https://www.instagram.com/p/ABC/')).toBe('https://www.instagram.com/p/ABC/');
  });
});
