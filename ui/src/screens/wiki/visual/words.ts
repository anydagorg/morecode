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
