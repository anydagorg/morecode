"""The same full cache under three rules: each drops another key."""

from visuals import records, step

# Of each key: minutes since it was read, times it was read, and when it was added.
KEYS = [("feed", 2, 40, 1), ("user:7", 1, 3, 2), ("cart:3", 30, 12, 3), ("post:9", 5, 8, 4)]
COLS = ["key", "last read", "reads", "added"]
ORDER = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th"}
rows = [[key, f"{ago} min ago", reads, ORDER[added]] for key, ago, reads, added in KEYS]


def drop(say, focus, rule, key):
    at = KEYS.index(rule(KEYS))
    assert KEYS[at][0] == key, f"{say}: it drops {KEYS[at][0]}"
    step(say, records(COLS, rows, focus=focus, bad=at, notes={at: "dropped"}))


step("The cache is full and a new key needs a place. Which one goes?", records(COLS, rows))
drop(
    "**LRU** drops the one nobody has read for longest: `cart:3`.",
    "last read",
    lambda keys: max(keys, key=lambda k: k[1]),
    "cart:3",
)
drop(
    "**LFU** drops the one read the fewest times: `user:7`.",
    "reads",
    lambda keys: min(keys, key=lambda k: k[2]),
    "user:7",
)
assert max(KEYS, key=lambda k: k[2])[0] == "feed"
drop(
    "**FIFO** drops the oldest: `feed`, the busiest key of all.",
    "added",
    lambda keys: min(keys, key=lambda k: k[3]),
    "feed",
)
