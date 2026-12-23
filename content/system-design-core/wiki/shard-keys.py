"""How much of the load each shard gets under three keys. A wire is as wide as its share."""

from visuals import at, column, scene, still


def key(name, load, shares, title, note, hot=None):
    """`shares` is (shard, percent) for each shard."""
    assert sum(percent for _, percent in shares) == 100
    s = scene(wide=(220, 250))
    s.part("key", "block", at(110, 34, size=(208, 60)), name=name)
    apart = 220 / len(shares)
    for i, (shard, percent) in enumerate(shares):
        x = round(apart * (i + 0.5), 1)
        s.part(f"s{i}", "database", at(x, 156, 0.72, badge=(-22 if i else 0, 78)), name=shard, note=f"{percent}%")
        if percent:
            s.wire(f"w{i}", "key", f"s{i}", width=round(percent * 0.4), through=["key", f"s{i}"], points=[(x, 62), (x, 138)])
    wires = [f"w{i}" for i, (_, percent) in enumerate(shares) if percent]
    if hot is None:
        return column(s.draw(done=wires, values={"key": load}), title=title, note=note)
    marks = {"bad": [f"s{hot}", f"w{hot}"], "badges": {f"s{hot}": ("too busy", "bad")}}
    return column(s.draw(values={"key": load}, **marks), title=title, note=note)


still(
    "The wider the line, the more of the load that shard gets.",
    key("user_id", "all users", [("1", 25), ("2", 25), ("3", 25), ("4", 25)], "Good: user_id", "Millions of values, spread evenly. A user's profile and orders stay together."),
    key("country", "all users", [("US", 90), ("Others", 10)], "Bad: country", "90% of the users are in the US, so one shard does the work.", hot=0),
    key("created_at", "new writes", [("1", 0), ("2", 0), ("3", 0), ("4", 100)], "Bad: created_at", "Every new write goes to the newest shard. The older ones sit idle.", hot=3),
)
