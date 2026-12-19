import { describe, it, expect, afterEach, vi } from 'vitest';
import { isPastDeadline, isUpcoming, todayIn } from '@/lib/calendrier';
import { siteTimeZone } from '@/lib/site';

describe('isPastDeadline', () => {
  const today = '2026-12-10';

  it('n’a pas de date limite : jamais dépassée', () => {
    expect(isPastDeadline(null, today)).toBe(false);
  });

  it('est dépassée la veille du jour limite', () => {
    expect(isPastDeadline('2026-12-09', today)).toBe(true);
  });

  it('n’est pas dépassée le jour même', () => {
    expect(isPastDeadline('2026-12-10', today)).toBe(false);
  });

  it('n’est pas dépassée dans le futur', () => {
    expect(isPastDeadline('2026-12-31', today)).toBe(false);
  });
});

describe('todayIn : le fuseau change le jour', () => {
  // 23 h UTC le 10 décembre : c’est déjà le 11 à Kiritimati (UTC+14), encore le 10 à UTC.
  const instant = new Date('2026-12-10T23:00:00Z');

  it('UTC : le 10', () => {
    expect(todayIn('UTC', instant)).toBe('2026-12-10');
  });

  it('un fuseau en avance : le 11', () => {
    expect(todayIn('Pacific/Kiritimati', instant)).toBe('2026-12-11');
  });

  it('une date limite du 10 est déjà passée à Kiritimati, pas en UTC', () => {
    expect(isPastDeadline('2026-12-10', todayIn('Pacific/Kiritimati', instant))).toBe(true);
    expect(isPastDeadline('2026-12-10', todayIn('UTC', instant))).toBe(false);
  });
});

describe('isUpcoming', () => {
  const today = '2026-12-10';

  it('une formation qui commence aujourd’hui est à venir', () => {
    expect(isUpcoming('2026-12-10', today)).toBe(true);
  });

  it('une formation passée n’est pas à venir', () => {
    expect(isUpcoming('2026-12-09', today)).toBe(false);
  });

  it('une formation future est à venir', () => {
    expect(isUpcoming('2027-01-15', today)).toBe(true);
  });

  it('sans date de début, la formation reste affichée', () => {
    expect(isUpcoming(null, today)).toBe(true);
  });
});

describe('siteTimeZone : réglage SITE_TIMEZONE', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sans réglage, UTC', () => {
    vi.stubEnv('SITE_TIMEZONE', '');
    expect(siteTimeZone()).toBe('UTC');
  });

  it('accepte un nom de fuseau IANA', () => {
    vi.stubEnv('SITE_TIMEZONE', 'Pacific/Kiritimati');
    expect(siteTimeZone()).toBe('Pacific/Kiritimati');
  });

  it('une valeur inconnue revient à UTC, avec un avertissement', () => {
    vi.stubEnv('SITE_TIMEZONE', 'Pas/Un_fuseau');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(siteTimeZone()).toBe('UTC');
    expect(warn).toHaveBeenCalled();
  });
});
