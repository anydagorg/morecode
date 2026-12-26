"""A query passes over the row groups that min and max rule out, for the column the file is sorted by
and not for another."""

from datetime import date, timedelta

from visuals import at, go, scene, step

COUNTRIES = ["AT", "BE", "DE", "ES", "FR", "IE", "IT", "NL", "PL", "PT"]
DAYS = [date(2026, 10, 1) + timedelta(n) for n in range(40)]
# (min, max) of each column, group by group, in a file sorted by day.
FOOTER = [{"day": (min(g), max(g)), "country": (min(COUNTRIES), max(COUNTRIES))} for g in (DAYS[n : n + 10] for n in range(0, 40, 10))]


def read(column, wanted):
    """The groups that may hold it."""
    return [n for n, group in enumerate(FOOTER) if group[column][0] <= wanted <= group[column][1]]


by_day, by_country = read("day", date(2026, 11, 2)), read("country", "PT")
assert by_day == [3] and by_country == [0, 1, 2, 3] and FOOTER[2]["day"][1] == date(2026, 10, 30)

ROWS, VALUE, COLUMNS = 1_000_000, 8, 20  # rows of a group, assumed bytes of a value
CHUNK_MB = ROWS * VALUE // 1_000_000
whole, one, four = len(FOOTER) * COLUMNS * CHUNK_MB, len(by_day) * 2 * CHUNK_MB, len(by_country) * 2 * CHUNK_MB
assert (whole, one, four) == (640, 16, 64)

s = scene(wide=(680, 290), narrow=(340, 440))
s.part("foot", "block", at(150, 44, size=(220, 56)), at(84, 38, size=(152, 56)), name="footer")
s.part("q", "server", at(470, 46, badge=(64, -18)), at(230, 34, badge=(0, 68)), name="Query")
SPANS = ["1–10 Oct", "11–20 Oct", "21–30 Oct", "31 Oct–9 Nov"]
X = [92, 258, 422, 588]
for n in range(4):
    s.part(f"g{n}", "block", at(X[n], 236, size=(150, 62), badge=(0, -42)), at(178, 160 + n * 76, size=(168, 58), badge=(122, 0)), name=f"group {n + 1}")
s.wire("ask", "q", "foot", points=[(440, 46), (264, 46)], narrow={"points": [(200, 36), (164, 36)]})
s.wire(
    "read", "q", "g3", points=[(470, 112), (470, 136), (588, 136), (588, 200)],
    narrow={"points": [(262, 34), (326, 34), (326, 124), (14, 124), (14, 388), (90, 388)]},
)


def show(say, column, wires=(), lit=(), **drawn):
    values = {f"g{n}": SPANS[n] if column == "day" else "AT–PT" for n in range(4)}
    values["foot"] = f"{column} min, max"
    hidden = [w for w in ("ask", "read") if w not in wires]
    step(say, s.draw(values=values, hidden=hidden, now=list(wires), filled={f"g{n}": 1 for n in lit}, **drawn))


show("A file of sales, sorted by day. Its footer has each row group's first and last day.", "day")
show("`SUM(revenue) WHERE day = '2026-11-02'`: the reader looks in the **footer** first.", "day", ["ask"], moves=[go("ask", tag="2 Nov?")])
show(
    "2 November is after 30 October, so groups 1, 2 and 3 **can't hold it**. They are skipped.",
    "day", badges={f"g{n}": "skipped" for n in range(3)},
)
show(
    f"It reads `day` and `revenue` of group 4 only: **{one} MB of {whole} MB**, before compression.",
    "day", ["read"], lit=by_day, badges={"q": ("€1,000,000", "done")}, moves=[go("read", tag="2 columns", ms=1200)],
)
show(
    f"`WHERE country = 'PT'`: every group runs from AT to PT, so **none is skipped**: {four} MB.",
    "country", lit=by_country, badges={f"g{n}": "read" for n in by_country},
)
