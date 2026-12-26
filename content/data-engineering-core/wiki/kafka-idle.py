"""Four counters on three partitions, and on six: a partition has one reader in a group."""

from visuals import at, column, scene, still

CLICKS, COUNTERS = 100, "ABCD"


def shared(partitions):
    """Each partition's counter, as evenly as whole partitions allow."""
    more, each = partitions % len(COUNTERS), partitions // len(COUNTERS)
    return [c for c in range(len(COUNTERS)) for _ in range(each + (c < more))]


def group(partitions, title, note):
    s, owners = scene(wide=(320, 364)), shared(partitions)
    step = 360 / partitions
    counter = [47 + i * 90 for i in range(4)]
    for p, owner in enumerate(owners):
        y = 2 + step * (p + 0.5)
        s.part(f"p{p}", "block", at(52, y, size=(100, 54)), name=f"partition {p}")
        mine = [i for i, c in enumerate(owners) if c == owner]
        s.part(f"c{owner}", "server", at(172, counter[owner], 0.8, beside=True, value=(81, 24)), name=f"Counter {COUNTERS[owner]}") if p == mine[0] else None
        enter = counter[owner] + (mine.index(p) - (len(mine) - 1) / 2) * 16
        bend = 109 + (p % 4) * 8
        s.wire(f"w{p}", f"p{p}", f"c{owner}", points=[(107, y), (bend, y), (bend, enter), (146, enter)])
    idle = [c for c in range(4) if c not in owners]
    for c in idle:
        s.part(f"c{c}", "server", at(172, counter[c], 0.8, beside=True, value=(81, 24)), name=f"Counter {COUNTERS[c]}")
    rate = f"{CLICKS / partitions:.0f} a second"
    values = {f"p{p}": rate for p in range(partitions)}
    values |= {f"c{c}": f"{CLICKS * owners.count(c) / partitions:.0f} a second" if c in owners else ("idle", "bad") for c in range(4)}
    return column(s.draw(values=values, now=[f"w{p}" for p in range(partitions)], bad=[f"c{c}" for c in idle]), title=title, note=note), owners


three, owners = group(3, "3 partitions", "Counter D has nothing to do until another one fails.")
assert owners == [0, 1, 2]
six, owners = group(6, "6 partitions", "All four work, but A and B have twice as much as C and D.")
assert owners == [0, 0, 1, 1, 2, 3]
still("Four counters in one group, and 100 clicks a second. A partition has only one of them at a time.", three, six)
