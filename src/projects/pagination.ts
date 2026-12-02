export type PaginationItem =
  | {
      readonly kind: 'page';
      readonly number: number;
      readonly current: boolean;
    }
  | { readonly kind: 'gap' };

/** Pages affichées autour de la page courante (comme FacetWP : 1 2 3 … 20). */
const NEIGHBOURS = 2;

/** Liste des numéros à afficher : première, dernière et voisines de la courante. */
export function paginationItems(
  current: number,
  total: number,
): PaginationItem[] {
  if (total <= 1) return [];
  const shown = new Set<number>([1, total]);
  for (
    let page = current - NEIGHBOURS;
    page <= current + NEIGHBOURS;
    page += 1
  ) {
    if (page >= 1 && page <= total) shown.add(page);
  }
  const pages = [...shown].sort((a, b) => a - b);
  const items: PaginationItem[] = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) items.push({ kind: 'gap' });
    items.push({ kind: 'page', number: page, current: page === current });
  });
  return items;
}
