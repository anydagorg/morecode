"""Three words typed, three lines of the index read, and the one show that is in all of them."""

from visuals import column, records, still

SHOWS = {
    12: ("Winter Choir", "Velden Hall", "9 May"),
    31: ("Paper Boats", "Old Mill", "2 June"),
    88: ("Paper Moons", "Velden Hall", "12 June"),
    204: ("Two Moons", "City Park", "3 July"),
}
index = {}
for show, (name, hall, _) in SHOWS.items():
    for word in f"{name} {hall}".lower().split():
        index.setdefault(word, []).append(show)
typed = "paper moons velden".split()
found = set.intersection(*(set(index[word]) for word in typed))
assert found == {88}
lines = ["moons", "park", "paper", "velden", "winter"]
assert all(word in index for word in lines)

still(
    "Someone types \"paper moons velden\". Only show 88 is in all three lists.",
    column(
        records(["word", "shows"], [[word, ", ".join(map(str, index[word]))] for word in lines], now=[lines.index(word) for word in typed]),
        title="The index: word to shows",
        note="A few of its lines. Three are read, and no show is opened.",
    ),
    column(
        records(["show", "name", "hall"], [[show, *SHOWS[show][:2]] for show in SHOWS], now=list(SHOWS).index(88)),
        title="The shows",
        note="The words of the name and of the hall are in the index.",
    ),
)
