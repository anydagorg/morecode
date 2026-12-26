"""Two jobs write one folder while a report reads it, with and without a table's log."""

from visuals import at, go, scene, step

SUNDAY, FIXED, PART, PARTS = 800_000, 780_000, 250_000, 4
MONDAY = PART * PARTS
half = SUNDAY + FIXED + 2 * PART  # the folder, mid-way
assert (MONDAY, half, FIXED + MONDAY) == (1_000_000, 2_080_000, 1_780_000)

s = scene(wide=(680, 300), narrow=(340, 478))
s.part("fix", "server", at(72, 60), at(284, 398), name="Fix job")
s.part("night", "server", at(72, 206), at(170, 32), name="Night job")
for id, name, wide, narrow in (
    ("sun2", "sun-fixed", (262, 60), (256, 298)),
    ("sun", "sun", (410, 60), (84, 298)),
    ("m1", "mon-1", (262, 176), (84, 140)),
    ("m2", "mon-2", (410, 176), (256, 140)),
    ("m3", "mon-3", (262, 244), (84, 208)),
    ("m4", "mon-4", (410, 244), (256, 208)),
):
    badge = (0, -36) if id == "sun" else (0, 0)
    s.part(id, "block", at(*wide, size=(130, 54), badge=badge), at(*narrow, size=(150, 54), badge=badge), name=name)
s.part("log", "block", at(586, 60, size=(150, 54)), at(62, 398, size=(112, 54)), name="log")
s.part("report", "browser", at(590, 206, badge=(0, 68)), at(170, 398, badge=(0, 66)), name="Report")
s.wire("put1", "night", "m1", points=[(108, 206), (170, 206), (170, 176), (192, 176)], narrow={"points": [(170, 90), (170, 140), (163, 140)]})
s.wire("put2", "fix", "sun2", points=[(108, 60), (192, 60)], narrow={"points": [(284, 362), (284, 330)]})
s.wire("list", "report", "m2", points=[(552, 196), (520, 196), (520, 176), (480, 176)], narrow={"points": [(170, 366), (170, 208), (177, 208)]})
s.wire("ask", "report", "log", points=[(586, 160), (586, 92)], narrow={"points": [(132, 398), (121, 398)]})
WIRES = ["put1", "put2", "list", "ask"]
FILES = ["sun", "sun2", "m1", "m2", "m3", "m4"]


def show(say, written, log, on=(), listed=(), **drawn):
    held = {"sun": SUNDAY, "sun2": FIXED, "m1": PART, "m2": PART, "m3": PART, "m4": PART}
    values = {f: f"€{held[f]:,}" if f in written else "not there" for f in FILES} | {"log": log}
    hidden = [w for w in WIRES if w not in on]
    step(say, s.draw(values=values, hidden=hidden, filled={f: 1 for f in written if f in listed} if listed else {f: 1 for f in written}, **drawn))


show("A lake folder holds Sunday's sales in one file, **€800,000**. Two jobs are about to write.", ["sun"], "not used")
show(
    "The night job writes Monday's €1,000,000 as 4 files, one after another. Two are there.",
    ["sun", "m1", "m2"], "not used", ["put1"], now="put1", moves=[go("put1", tag="4 files")],
)
show(
    "A fix job writes Sunday again, at €780,000, and has not yet deleted the old file.",
    ["sun", "sun2", "m1", "m2"], "not used", ["put2"], now="put2", moves=[go("put2", tag="sun")],
)
show(
    "A report lists the folder and adds what it finds: **€2,080,000**, a total that was never true.",
    ["sun", "sun2", "m1", "m2"], "not used", ["list"], now="list", badges={"report": ("€2,080,000", "bad")}, moves=[go("-list")],
)
show(
    "With a **table format** a file counts only once the **log** lists it. The report gets €800,000.",
    ["sun", "sun2", "m1", "m2"], "lists sun", ["ask"], listed=["sun"], now="ask", badges={"report": ("€800,000", "done")}, moves=[go("ask", tag="which?")],
)
show(
    "Each job ends with **one entry** in the log. A report then gets all of both: **€1,780,000**.",
    FILES, "lists 5 files", ["ask"], listed=["sun2", "m1", "m2", "m3", "m4"], now="ask", badges={"report": ("€1,780,000", "done"), "sun": "not listed"},
)
