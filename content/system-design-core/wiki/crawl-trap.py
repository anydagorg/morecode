"""A calendar with a link to the next month, for ever, and the two limits that end it."""

from visuals import at, go, scene, step

FIRST, PAUSE, DEPTH, MOST = (2027, 1), 5, 20, 200_000


def month(n):
    """The month n months after the first."""
    year, m = divmod(FIRST[0] * 12 + FIRST[1] - 1 + n, 12)
    return f"{year}-{m + 1:02}"


a_day = 86_400 // PAUSE
assert a_day == 17_280 and month(a_day) == "3467-01"
# The home page is the start, and it links to the first month: that is 1 link away.
last = month(DEPTH - 1)
assert last == "2028-08"

names = [month(0), month(1), last, month(a_day)]
s = scene(wide=(680, 176), narrow=(340, 392))
s.part("title", "none", at(340, 20), at(100, 20), name="The club's calendar")
for i, name in enumerate(names):
    s.part(f"c{i}", "block", at(78 + i * 175, 88, size=(116, 62), badge=(0, 54)), at(100, 78 + i * 92, size=(140, 58), badge=(150, 0)), name=name)
for i in range(3):
    s.wire(f"w{i}", f"c{i}", f"c{i + 1}", label="…" if i else None, narrow={})

step(
    "The page for January 2027 has a link to the next month.",
    s.draw(now="w0", hidden=["w1", "w2"], values={"c0": "fetched", "c1": "found", "c2": "not yet", "c3": "not yet"}, moves=[go("w0", tag="next")]),
)
step(
    "So has every month. Each has a new address and a new text: **no check stops it**.",
    s.draw(now=["w0", "w1"], hidden="w2", values={"c0": "fetched", "c1": "fetched", "c2": "not yet", "c3": "not yet"}, badges={"c1": "new"}, moves=[go("w1", tag="next")]),
)
step(
    f"At a page every {PAUSE} seconds, one day takes us to **January 3467**.",
    s.draw(bad=["w0", "w1", "w2"], values={"c0": "fetched", "c1": "fetched", "c2": "fetched", "c3": "fetched"}, badges={"c3": ("after one day", "bad")}, moves=[go("w0", "w1", "w2", tag="next", ms=2800)]),
)
step(
    f"First limit: at most **{DEPTH} links from the start**. We leave in August 2028.",
    s.draw(now=["w0", "w1"], hidden="w2", values={"c0": "1 link away", "c1": "2 links away", "c2": "20 links away", "c3": "never seen"}, badges={"c2": ("stop", "done")}, moves=[go("w0", "w1", tag="next", ms=2000)]),
)
step(
    f"Second limit: **{MOST:,} pages a site**, for traps that stay near the start.",
    s.draw(now=["w0", "w1"], hidden="w2", values={"c0": "1 link away", "c1": "2 links away", "c2": "20 links away", "c3": "never seen"}, badges={"c2": ("stop", "done")}),
)
