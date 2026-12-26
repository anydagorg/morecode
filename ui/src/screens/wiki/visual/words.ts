/* What a drawing says in words, for a reader that does not see it. `crates/morecode/src/visuals.rs`
   says the same in a terminal. */
import type { Schemas } from "../../../api/client";

const pair = (name: string | null | undefined, note: string | null | undefined) =>
  [name, note].filter(Boolean).join(": ");

/** Nothing for the pictures of an algorithm, whose caption says what they show. */
export function pictureWords(picture: Schemas["Picture"]): string {
  const said = () => {
    switch (picture.kind) {
      case "scene":
        return [
          ...picture.parts.map((part) => pair(part.name, part.note)),
          ...picture.wires.map((wire) => wire.label ?? ""),
        ];
      case "bars":
        return picture.bars.map((bar) => pair(bar.name, bar.text));
      case "records":
        return [picture.cols, ...picture.rows].map((row) => row.join(", "));
      case "curves":
        return picture.lines.map(({ name, points }) => {
          const end = points.at(-1);
          return `${name}: ${end?.y} ${picture.up.name} at ${end?.x} ${picture.across.name}`;
        });
      case "plot": {
        const shapes = ["circles", "squares", "triangles"];
        return [
          `${picture.up.name} against ${picture.across.name}`,
          ...picture.groups.map((name, i) => `${name} (${shapes[i]})`),
          ...picture.lines.map((line) => line.name ?? ""),
          ...picture.points.map((point) => point.label ?? ""),
        ];
      }
      case "matrix":
        return [matrixWords(picture)];
      case "ring":
        return [
          [picture.title, picture.note].filter(Boolean).join(", "),
          ...picture.nodes
            .filter(({ id }) => !picture.hidden.includes(id))
            .map(({ name, at }) => `${name} at ${at}`),
        ];
      default:
        return [];
    }
  };
  return [...new Set(said().filter(Boolean))].join("; ");
}

/** The grids of a matrix, each with its size, the names of its columns and, where the numbers are
 * written, its rows, and the signs between them. `crates/morecode/src/visuals.rs` says the same. */
function matrixWords(picture: Schemas["MatrixPicture"]): string {
  return picture.grids
    .map((grid, n) => {
      const sign = n > 0 ? ` ${picture.signs[n - 1] ?? ""} ` : "";
      const columns = grid.cells[0]?.length ?? 0;
      let words = `${grid.title ?? "grid"} (${grid.cells.length} × ${columns})`;
      const same = grid.rows.length > 0 && grid.rows.join("\n") === grid.cols.join("\n");
      const written = grid.cells.some((row) => row.some((cell) => typeof cell?.text === "string"));
      if (grid.cols.length) words += `, ${same ? "rows and " : ""}columns ${grid.cols.join(", ")}`;
      if (grid.rows.length && !same && !written) words += `, rows ${grid.rows.join(", ")}`;
      if (written) {
        const lines = grid.cells.map((row, i) => {
          const cells = row.map((cell) => (cell === null ? "hidden" : (cell.text ?? "blank")));
          const name = grid.rows[i];
          return name === undefined ? cells.join(" ") : `${name}: ${cells.join(" ")}`;
        });
        words += `: ${lines.join(" | ")}`;
      }
      return sign + words;
    })
    .join("");
}
