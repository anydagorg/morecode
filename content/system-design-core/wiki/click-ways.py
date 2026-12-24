"""Three ways from clicks to a chart: count when asked, add 1 at each click, or count from a log."""

from visuals import at, column, scene, still

YEAR = 12_960 * 365
assert round(YEAR / 10**6, 1) == 4.7
ROWS = (30, 134, 238)


def way(title, note, middle, last, badge, **marks):
    s = scene(wide=(210, 324))
    s.part("clicks", "phone", at(105, ROWS[0], 0.8), name="Clicks")
    s.part("middle", middle[0], at(105, ROWS[1], 0.8), name=middle[1])
    s.part("last", last[0], at(105, ROWS[2], 0.8, badge=(0, 68)), name=last[1])
    s.wire("w1", "clicks", "middle", leave="bottom", enter="top")
    s.wire("w2", "middle", "last", leave="bottom", enter="top")
    return column(s.draw(badges={"last": badge}, **marks), title=title, note=note)


still(
    "Three ways to get from clicks to a chart. We take the last one.",
    way(
        "Count when asked", "Exact and simple. But one ad's year is 4.7 million clicks to read.",
        ("database", "All clicks"), ("browser", "Chart"), ("slow", "bad"), bad="w2",
    ),
    way(
        "Add 1 at each click", "Quick to read. But a busy ad has 4,000 clicks a second at one row.",
        ("server", "Click servers"), ("table", "One row"), ("4,000 wait", "bad"), bad="w2",
    ),
    way(
        "Log, then count", "One write stands for many clicks. It costs two more parts to run.",
        ("queue", "Log"), ("server", "Counter"), ("our pick", "done"), now=["w1", "w2"],
    ),
)
