"""`hash % 3` becomes `hash % 4`: nine events on three databases, then on four."""

from visuals import at, go, scene, step

EVENTS = range(1, 10)
before = {event: event % 3 for event in EVENTS}
after = {event: event % 4 for event in EVENTS}
moved = [event for event in EVENTS if before[event] != after[event]]
assert len(moved) == 7 and {before[e] for e in moved} | {after[e] for e in moved} == {0, 1, 2, 3}

s = scene(wide=(680, 240), narrow=(340, 230))
s.part("rule", "none", at(340, 20, value=(0, 24)), at(170, 20, value=(0, 24)), name="The rule")
for n in range(4):
    s.part(
        f"db{n}",
        "database",
        at(100 + 160 * n, 134, badge=(0, -48), value=(0, 76)),
        at(49 + 80 * n, 134, scale=0.8, badge=(0, -44), value=(0, 68)),
        name=f"DB {n}",
    )
for n in range(3):
    s.wire(f"w{n}", f"db{n}", f"db{n + 1}", plain=True)


def held(places, mark=None):
    """What each database holds, as numbers in a row."""
    lists = {n: " ".join(str(e) for e in EVENTS if places[e] == n) for n in range(4)}
    return {f"db{n}": (events, mark) for n, events in lists.items() if events}


def way(event):
    a, b = before[event], after[event]
    return go(*(f"w{n}" for n in range(a, b))) if a < b else go(*(f"-w{n}" for n in range(a - 1, b - 1, -1)))


three, four = {"rule": "hash % 3"}, {"rule": "hash % 4"}
early = {"hidden": "w2", "open": "db3"}

step("Nine events live on three databases. Each goes to its hash % 3.", s.draw(values=held(before) | three, **early))
step(
    f"The hash of event 4 is 4. The remainder of 4 / 3 is {before[4]}, so it lives on DB {before[4]}.",
    s.draw(values=held(before) | three, now=f"db{before[4]}", **early),
)
step("A fourth database joins. Now the rule is hash % 4.", s.draw(values=held(before) | four, now="db3"))
step(
    f"**{len(moved)} of the {len(EVENTS)} events** have to move, and every database takes part.",
    s.draw(values=held(after) | four, bad=[f"db{n}" for n in range(4)], moves=[way(event) for event in moved]),
)
step(
    f"In a cache, those {len(moved)} are now misses, all at the same time.",
    s.draw(
        values=held(after) | four,
        bad=[f"db{n}" for n in range(4)],
        badges={"db3": (f"{len(moved)} misses", "bad")},
    ),
)
