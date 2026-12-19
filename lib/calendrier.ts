import { siteTimeZone } from '@/lib/site';

/** Jour calendaire (AAAA-MM-JJ) de l’instant `now`, dans le fuseau `timeZone`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Aujourd’hui, dans le fuseau du site. */
export function todayOnSite(now: Date = new Date()): string {
  return todayIn(siteTimeZone(), now);
}

/** Vrai si la date limite (AAAA-MM-JJ) est passée : le jour limite reste ouvert toute la journée. */
export function isPastDeadline(dateLimite: string | null, today: string): boolean {
  return dateLimite !== null && dateLimite < today;
}

/**
 * Vrai si la formation est à venir : sa date de début est aujourd’hui ou plus tard.
 * Sans date de début, on ne sait pas si elle est passée : elle reste affichée, le bureau peut la compléter.
 */
export function isUpcoming(dateDebut: string | null, today: string): boolean {
  return dateDebut === null || dateDebut >= today;
}

/** Jour, mois et année d’un instant, dans le fuseau donné, en français (« 14 », « mars », « 2027 »). */
export function jourMoisAnnee(instant: Date, timeZone: string): { jour: string; mois: string; annee: string } {
  const partie = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('fr-FR', { timeZone, ...options }).format(instant);
  return { jour: partie({ day: 'numeric' }), mois: partie({ month: 'long' }), annee: partie({ year: 'numeric' }) };
}

/** Date en toutes lettres, en français, dans le fuseau donné : « 14 mars 2027 ». */
export function formaterDateLongue(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone }).format(instant);
}

/**
 * Ordre de l’agenda : les formations à venir d’abord, de la plus proche à la plus lointaine, puis celles qui
 * n’ont pas de date, puis les formations passées, de la plus récente à la plus ancienne.
 */
export function comparerAgenda(
  a: { date_debut: string | null },
  b: { date_debut: string | null },
  today: string,
): number {
  const passeeA = a.date_debut !== null && a.date_debut < today;
  const passeeB = b.date_debut !== null && b.date_debut < today;
  if (passeeA !== passeeB) return passeeA ? 1 : -1;
  if (a.date_debut === null || b.date_debut === null) {
    return Number(a.date_debut === null) - Number(b.date_debut === null);
  }
  return passeeA ? b.date_debut.localeCompare(a.date_debut) : a.date_debut.localeCompare(b.date_debut);
}
