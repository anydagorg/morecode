"""What to say about a component: what it buys and what it costs, with a cache as the example."""

from visuals import at, column, scene, still

CACHE_MS, DATABASE_MS = 1, 50  # as the Caching lesson has them
left_before, left_now = 80, 79
assert left_now == left_before - 1


def side(title, note, **picture):
    s = scene(wide=(310, 226))
    s.part("app", "server", (36, 102), name="Server")
    s.part("cache", "cache", at(180, 44, value=(82, 6)), name="Cache")
    s.part("db", "database", at(180, 166, value=(82, 0)), name="Database")
    s.wire("copy", "app", "cache", shift=-10, bend=108)
    s.wire("row", "app", "db", shift=10, bend=108)
    return column(s.draw(filled={"cache": 1}, **picture), title=title, note=note)


still(
    "Say both for every component you name. Here it is a cache in a ticket booking service.",
    side(
        "What it buys",
        f"Speed: about {CACHE_MS} ms for a read, in place of {DATABASE_MS} ms.",
        now="copy",
        values={"cache": f"{CACHE_MS} ms", "db": f"{DATABASE_MS} ms"},
    ),
    side(
        "What it costs",
        "The copy can be old, and there is one more thing that can fail.",
        bad="copy",
        back="copy",
        badges={"cache": ("old", "bad")},
        values={"cache": (f"{left_before} seats", "bad"), "db": f"{left_now} seats"},
    ),
)
