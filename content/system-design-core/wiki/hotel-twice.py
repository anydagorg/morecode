"""Ines presses Book twice: two servers, one key, one booking.

Ran on Postgres 18: the second INSERT waits for the first commit, then fails on the unique key."""

from visuals import at, go, scene, step

KEY, NUMBER = "e41c", "61502"
s = scene(wide=(680, 300), narrow=(340, 440))
s.part("ines", "browser", at(66, 134, value=(0, 72), badge=(0, -46)), at(170, 58, value=(92, 0), badge=(0, -42)), name="Ines")
s.part("a", "server", at(330, 56, badge=(98, -28)), at(76, 206, badge=(0, 72)), name="Server A")
s.part("b", "server", at(330, 212, badge=(98, -28)), at(264, 206, badge=(0, 72)), name="Server B")
s.part("table", "database", at(590, 134, value=(0, 72)), at(170, 346, value=(0, 72)), name="Bookings")
s.wire("one", "ines", "a", points=[(108, 124), (200, 124), (200, 56), (296, 56)], narrow={"points": [(156, 118), (156, 140), (76, 140), (76, 166)]})
s.wire("two", "ines", "b", points=[(108, 144), (200, 144), (200, 212), (296, 212)], narrow={"points": [(184, 118), (184, 140), (264, 140), (264, 166)]})
s.wire("wa", "a", "table", points=[(364, 56), (508, 56), (508, 122), (556, 122)], narrow={"points": [(110, 206), (156, 206), (156, 307)]})
s.wire("wb", "b", "table", points=[(364, 212), (508, 212), (508, 146), (556, 146)], narrow={"points": [(230, 206), (184, 206), (184, 307)]})

bookings = {}


def insert(key, number):
    """A key can be in the table only once."""
    if key in bookings:
        return False
    bookings[key] = number
    return True


key = {"ines": f"key {KEY}"}
step(
    f"The review page opens, and the app makes **one key** for this stay: `{KEY}`.",
    s.draw(values={"ines": (f"key {KEY}", "now"), "table": "no booking yet"}),
)
step(
    "Ines presses Book twice. Two requests leave with **the same key**.",
    s.draw(now=["one", "two"], values=key | {"table": "no booking yet"}, moves=[go("one", tag=f"{KEY}, twice", ms=1500), go("two", ms=1500)]),
)
assert insert(KEY, NUMBER)
step(
    "A writes the booking first. B writes the same key and has to wait.",
    s.draw(now="wa", open="wb", values=key | {"table": "not committed"}, badges={"b": "waits"}, moves=[go("wa", tag=KEY, ms=1300), go("wb", tag=KEY, ms=2200)]),
)
step(
    f"A takes the three nights and commits. The booking has number {NUMBER}.",
    s.draw(now="wa", open="wb", values=key | {"table": (f"{KEY}: {NUMBER}", "now")}, badges={"a": ("committed", "done"), "b": "waits"}, moves=[go("wa", tag="commit")]),
)
assert not insert(KEY, "61503") and len(bookings) == 1
step(
    "Now B's write fails: a key fits in the table **only once**. No night is taken.",
    s.draw(bad="wb", values=key | {"table": f"{KEY}: {NUMBER}"}, badges={"a": ("committed", "done"), "b": ("key is taken", "bad")}),
)
step(
    "B finds the booking by its key and sends that. **Pressed twice, booked once.**",
    s.draw(
        now=["wb", "two"], back=["wb", "two"], values=key | {"table": f"{KEY}: {NUMBER}"}, badges={"a": ("committed", "done"), "ines": (f"no. {NUMBER}", "done")},
        moves=[go("-wb", "-two", tag=NUMBER, ms=2400)],
    ),
)
