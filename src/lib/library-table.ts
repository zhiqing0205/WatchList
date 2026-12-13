import type { LibraryIndex, LibraryRow } from "./catalog";

// Share one set of column names across the index. Filter and sort still work
// locally for the whole collection, without sending a full object per title.
export function libraryTable({ rows, tags }: LibraryIndex) {
  const columns = Object.keys(rows[0] ?? {}) as (keyof LibraryRow)[];
  return { tags, columns, cells: rows.map(row => columns.map(key => row[key])) };
}

export type LibraryTable = ReturnType<typeof libraryTable>;

export function readLibraryTable({ tags, columns, cells }: LibraryTable): LibraryIndex {
  return {
    tags,
    rows: cells.map(values =>
      Object.fromEntries(columns.map((key, i) => [key, values[i]])) as LibraryRow
    ),
  };
}
