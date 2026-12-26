"""Two ways to keep a log from growing for ever: by time for clicks, by key for prices."""

from visuals import at, column, scene, still

DAYS = ["Sun 1", "Mon 2", "Tue 3", "Wed 4", "Thu 5", "Fri 6", "Sat 7", "Sun 8"]
KEEP = 7
PRICES = [("pen", 14), ("ink", 8), ("pad", 4), ("pen", 15), ("pad", 3)]
last = {key: offset for offset, (key, _) in enumerate(PRICES)}
kept = sorted(last.values())
assert kept == [1, 3, 4] and [PRICES[i] for i in kept] == [("ink", 8), ("pen", 15), ("pad", 3)]

by_time = scene(wide=(320, 164))
for i, day in enumerate(DAYS):
    by_time.part(f"d{i}", "block", at(40 + i % 4 * 80, [52, 122][i // 4], size=(76, 54)), name=day)
stay = [i for i in range(len(DAYS)) if i >= len(DAYS) - KEEP]
assert len(stay) == KEEP and stay[0] == 1

by_key = scene(wide=(320, 164))
for row, y in (("a", 52), ("b", 122)):
    for i in range(len(PRICES)):
        by_key.part(f"{row}{i}", "block", at(32 + i * 64, y, size=(61, 54)), name=str(i))
texts = [f"{key} {price}" for key, price in PRICES]
still(
    "Seven days of clicks, whatever they say, or the last price of each product, however old it is.",
    column(
        by_time.draw(values={f"d{i}": "kept" if i in stay else "deleted" for i in range(len(DAYS))}, filled={f"d{i}": 1 for i in stay}),
        title="clicks: keep by time", note="Late on Sunday 8 November. Clicks older than 7 days are deleted.",
    ),
    column(
        by_key.draw(
            values={f"a{i}": text for i, text in enumerate(texts)} | {f"b{i}": texts[i] if i in kept else "gone" for i in range(len(PRICES))},
            filled={f"a{i}": 1 for i in range(len(PRICES))} | {f"b{i}": 1 for i in kept},
        ),
        title="prices: keep by key", note="Before and after compaction. The last price of pen, ink and pad stays, at its old offset.",
    ),
)
