import { paginationItems } from './pagination';

const render = (current: number, total: number) =>
  paginationItems(current, total)
    .map((item) =>
      item.kind === 'gap'
        ? '…'
        : item.current
          ? `[${item.number}]`
          : `${item.number}`,
    )
    .join(' ');

describe('paginationItems', () => {
  it.each([
    [1, 1, ''],
    [1, 20, '[1] 2 3 … 20'],
    [10, 20, '1 … 8 9 [10] 11 12 … 20'],
    [20, 20, '1 … 18 19 [20]'],
    [3, 5, '1 2 [3] 4 5'],
    [4, 20, '1 2 3 [4] 5 6 … 20'],
  ])('page %i sur %i : %s', (current, total, expected) => {
    expect(render(current, total)).toBe(expected);
  });
});
