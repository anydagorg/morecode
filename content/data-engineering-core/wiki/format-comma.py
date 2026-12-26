"""A CSV line with a comma inside a value: split wrongly, quoted, and checked against a schema."""

import csv

from visuals import at, go, scene, step

PLAIN, QUOTED = "ink, blue,2,16", '"ink, blue",2,16'
COLUMNS = ["product", "quantity", "revenue"]
split, read = PLAIN.split(","), next(csv.reader([QUOTED]))
assert split == ["ink", " blue", "2", "16"] and read == ["ink, blue", "2", "16"]
assert len(split) == len(COLUMNS) + 1 and not split[1].strip().isdigit()

s = scene(wide=(680, 248), narrow=(340, 410))
s.part("line", "block", at(226, 40, size=(250, 60), badge=(0, 48)), at(170, 34, size=(240, 60), badge=(0, 41)), name="the line")
s.part("schema", "block", at(532, 40, size=(250, 60)), at(170, 116, size=(240, 60)), name="schema")
NAMES = [*COLUMNS, "left over"]
for i, name in enumerate(NAMES):
    s.part(f"c{i}", "block", at(92 + i * 165, 180, size=(148, 60), badge=(0, 46)), at(86 + (i % 2) * 168, 270 + (i // 2) * 84, size=(156, 56), badge=(0, 40)), name=name)
s.wire("read", "line", "c1", points=[(226, 76), (226, 144)], narrow={"points": [(170, 154), (170, 232)]})


def show(say, line, cells, schema="none", reading=False, **drawn):
    values = {"line": line, "schema": schema} | {f"c{i}": cell for i, cell in enumerate(cells)}
    step(say, s.draw(values=values, hidden=[] if reading else ["read"], **drawn))


EMPTY = ["empty"] * 4
show("Order 4301 is 2 bottles of `ink, blue` for €16. The export writes it with a comma between values.", PLAIN, EMPTY)
show(
    "A reader that splits at **every comma** finds 4 values for 3 columns, and `quantity` is `blue`.",
    PLAIN, split[:1] + ["blue"] + split[2:], reading=True, now="read", badges={"c1": ("no number", "bad"), "c3": ("no column", "bad")}, moves=[go("read", tag="4 values")],
)
show(
    "**Quotes** around the value keep its comma inside. A reader that knows CSV now finds 3.",
    QUOTED, [*read, "nothing"], reading=True, now="read", moves=[go("read", tag="3 values")],
)
show(
    "A CSV still says nothing about types. A **schema**, kept apart from the file, does.",
    QUOTED, [*read, "nothing"], schema="text, number, €", now="schema",
)
show(
    "Should an unquoted line arrive again, the load **stops**: 4 values for 3 columns.",
    PLAIN, ["not loaded"] * 3 + ["nothing"], schema="text, number, €", badges={"line": ("4 values", "bad")},
)
