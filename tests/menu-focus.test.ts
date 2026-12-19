import { describe, it, expect } from 'vitest';
import { cibleTabulation } from '@/lib/menu-focus';

describe('boucle du focus dans le menu mobile', () => {
  it('revient au premier élément après le dernier, en avançant avec Tab', () => {
    expect(cibleTabulation(3, 4, false)).toBe(0);
  });

  it('va au dernier élément avant le premier, en reculant avec Maj+Tab', () => {
    expect(cibleTabulation(0, 4, true)).toBe(3);
  });

  it('laisse le navigateur gérer Tab au milieu de la liste', () => {
    expect(cibleTabulation(1, 4, false)).toBeNull();
    expect(cibleTabulation(2, 4, true)).toBeNull();
  });

  it('ramène le focus dans le menu s’il en est sorti', () => {
    expect(cibleTabulation(-1, 4, false)).toBe(0);
    expect(cibleTabulation(-1, 4, true)).toBe(3);
  });

  it('ne fait rien dans un menu sans élément focalisable', () => {
    expect(cibleTabulation(0, 0, false)).toBeNull();
  });
});
