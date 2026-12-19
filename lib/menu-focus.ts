/**
 * Où envoyer le focus quand Tab (ou Maj+Tab) sort de la liste focalisable du menu mobile : on reboucle sur le
 * premier ou le dernier élément, pour que le focus reste dans le panneau. `null` : le navigateur gère la touche.
 * `index` vaut -1 quand le focus n'est pas dans la liste.
 */
export function cibleTabulation(index: number, total: number, arriere: boolean): number | null {
  if (total === 0) return null;
  if (arriere) return index <= 0 ? total - 1 : null;
  return index < 0 || index === total - 1 ? 0 : null;
}
