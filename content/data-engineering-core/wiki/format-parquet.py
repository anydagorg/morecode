"""Inside a Parquet file of 40 days of sales: row groups, column chunks, and the footer."""

from datetime import date, timedelta

from visuals import at, column, records, scene, still

COUNTRIES = ["AT", "BE", "DE", "ES", "FR", "IE", "IT", "NL", "PL", "PT"]
DAYS = [date(2026, 10, 1) + timedelta(n) for n in range(40)]
A_DAY, COLUMNS, GROUPS = 100_000, 20, 4
# Sorted by day, so a group is 10 days in a row, and every country sells on each of them.
groups = [DAYS[n * 10 : n * 10 + 10] for n in range(GROUPS)]
assert len(DAYS) * A_DAY == GROUPS * 1_000_000 and DAYS[-1] == date(2026, 11, 9)


def day(d):
    return f"{d.day} {d:%b}"


spans = [f"{day(g[0])[:-4] if g[0].month == g[-1].month else day(g[0])}–{day(g[-1])}" for g in groups]
assert spans == ["1–10 Oct", "11–20 Oct", "21–30 Oct", "31 Oct–9 Nov"]
countries = f"{min(COUNTRIES)}–{max(COUNTRIES)}"

s = scene(wide=(320, 330))
s.part("head", "none", (160, 14), name="row group 1")
for i, (id, name) in enumerate([("day", "day"), ("country", "country"), ("rest", f"{COLUMNS - 2} more")]):
    s.part(id, "block", at(56 + i * 104, 56, size=(96, 52)), name=name)
for n in range(1, GROUPS):
    s.part(f"g{n}", "block", at(160, 56 + n * 60, size=(304, 52)), name=f"row group {n + 1}")
s.part("foot", "block", at(160, 298, size=(304, 56)), name="footer")

still(
    "A Parquet file of 4 million sales, sorted by day: 4 row groups, then the footer.",
    column(
        s.draw(values={"day": "chunk", "country": "chunk", "rest": "chunks", "foot": "min and max"} | {f"g{n}": f"{COLUMNS} chunks" for n in range(1, GROUPS)}, now="foot"),
        title="The file, start to end",
        note="Inside a group, each column lies in one piece: a column chunk.",
    ),
    column(
        records(["group", "day", "country"], [[n + 1, span, countries] for n, span in enumerate(spans)]),
        title="Its footer, read first",
        note="The lowest and the highest value of each column in each group.",
    ),
)
