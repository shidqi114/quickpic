// How to lay out a number of equal pictures so all of them show at once.
// Pure module: unit tests import it directly.

/** The columns and the picture width that use a box best. `aspect` is width / height; every length is in the same measure. */
export function bestGrid(count: number, width: number, height: number, aspect: number, gap: number): { columns: number; tile: number } {
  let best = { columns: 1, tile: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const tile = Math.min((width - gap * (columns - 1)) / columns, ((height - gap * (rows - 1)) / rows) * aspect);
    if (tile > best.tile) best = { columns, tile };
  }
  return best;
}
