import { describe, it, expect } from 'vitest';
import {
  TAILLE_MAX_PHOTO,
  cheminPhoto,
  cheminPhotoAccueil,
  detecterTypePhoto,
  MAX_PHOTOS_PAR_PUBLICATION,
  MAX_PHOTOS_PAR_ENVOI,
} from '@/lib/photos';

const enOctets = (texte: string) => new TextEncoder().encode(texte);

describe('détection du format d’une photo', () => {
  it('reconnaît un JPEG à ses premiers octets', () => {
    expect(detecterTypePhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/jpeg');
  });

  it('reconnaît un PNG à sa signature', () => {
    expect(detecterTypePhoto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe(
      'image/png',
    );
  });

  it('reconnaît un WebP : RIFF, puis WEBP à l’octet 8', () => {
    const entete = new Uint8Array([...enOctets('RIFF'), 0, 0, 0, 0, ...enOctets('WEBP')]);
    expect(detecterTypePhoto(entete)).toBe('image/webp');
  });

  it('refuse un SVG, même à l’extension ou au type déclaré corrects', () => {
    expect(detecterTypePhoto(enOctets('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
  });

  it('refuse un texte ordinaire et un en-tête trop court', () => {
    expect(detecterTypePhoto(enOctets('Bonjour à tous, voici la photo'))).toBeNull();
    expect(detecterTypePhoto(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe('chemin de stockage d’une photo', () => {
  it('range la photo dans le dossier de sa publication, avec une extension choisie par le format', () => {
    expect(cheminPhoto('a1', 'image/png', 'x9')).toBe('a1/x9.png');
    expect(cheminPhoto('a1', 'image/jpeg', 'x9')).toBe('a1/x9.jpg');
    expect(cheminPhoto('a1', 'image/webp', 'x9')).toBe('a1/x9.webp');
  });
});

describe('chemin de la photo d’accueil', () => {
  it('la range dans le dossier accueil, avec l’extension de son format réel', () => {
    expect(cheminPhotoAccueil('image/jpeg', 'x9')).toBe('accueil/x9.jpg');
    expect(cheminPhotoAccueil('image/webp', 'x9')).toBe('accueil/x9.webp');
  });
});

describe('limites des photos', () => {
  it('fixe les limites de la spec : 8 par publication, 4 par envoi, 5 Mo', () => {
    expect(MAX_PHOTOS_PAR_PUBLICATION).toBe(8);
    expect(MAX_PHOTOS_PAR_ENVOI).toBe(4);
    expect(TAILLE_MAX_PHOTO).toBe(5 * 1024 * 1024);
  });
});
