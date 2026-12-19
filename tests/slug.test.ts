import { describe, it, expect } from 'vitest';
import { slugify } from '@/lib/slug';

describe('slugify', () => {
  it('retire accents et ponctuation', () => {
    expect(slugify('Mon travail, ma dignité')).toBe('mon-travail-ma-dignite');
  });
});
