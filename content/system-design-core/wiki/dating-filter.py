"""A Bloom filter of eight switches: two people go in, and three are looked up."""

import hashlib

from visuals import at, scene, step

COUNT, HASHES = 8, 3


def switches(name):
    """The switches of a name, from a real hash of it."""
    digest = hashlib.sha256(name.encode()).digest()
    return sorted({digest[i] % COUNT for i in range(HASHES)})


def said(name):
    """The numbers written on them, from 1."""
    numbers = [i + 1 for i in switches(name)]
    assert len(numbers) == HASHES
    return f"{numbers[0]}, {numbers[1]} and {numbers[2]}"


on = set()
s = scene(wide=(680, 236), narrow=(340, 236))
s.part("who", "person", at(340, 44, value=(62, -14), badge=(80, 16)), at(170, 44, value=(62, -14), badge=(80, 16)))
for i in range(COUNT):
    s.part(f"s{i}", "block", at(46 + i * 84, 198, size=(72, 58)), at(22 + i * 42.3, 198, size=(38, 58)), name=str(i + 1))

def way(middle, targets):
    """A wire to each target, none on top of another: the furthest one turns first, on its own side."""
    starts = [middle - 13, middle, middle + 13]
    for start, x in zip(starts, targets):
        further = sum(other < x for other in targets) if x < start else sum(other > x for other in targets)
        turn = 98 + 14 * further
        yield [(start, 82), (start, turn), (x, turn), (x, 161)]


for name in ["Hugo", "Oscar", "Karim", "Lucas"]:
    mine = switches(name)
    wide, narrow = way(340, [46 + i * 84 for i in mine]), way(170, [22 + i * 42.3 for i in mine])
    for i, points, small in zip(mine, wide, narrow):
        s.wire(f"{name}{i}", "who", f"s{i}", points=points, narrow={"points": small})


def picture(name, badge, bad=()):
    """Nothing travels: a step with moves would show the person before until they arrive."""
    mine = [f"{name}{i}" for i in switches(name)]
    wrong = [f"{name}{i}" for i in bad]
    return s.draw(
        now=[wire for wire in mine if wire not in wrong], bad=wrong, hidden=[wire for wire in s.wires if wire not in mine],
        filled={f"s{i}": 1 for i in on}, values={"who": name} | {f"s{i}": "on" if i in on else "off" for i in range(COUNT)},
        badges={"who": badge},
    )


def has(name):
    return set(switches(name)) <= on


on |= set(switches("Hugo"))
step(f"Maya swipes on Hugo. His id turns on **three switches**: {said('Hugo')}.", picture("Hugo", "add"))
on |= set(switches("Oscar"))
assert set(switches("Oscar")) & set(switches("Hugo")) == {0}
step(f"Oscar turns on {said('Oscar')}. Switch 1 was on already, which is fine.", picture("Oscar", "add"))
assert has("Hugo")
step("The builder asks about Hugo. All three are on: **seen**, so leave him out.", picture("Hugo", ("seen", "done")))
off = [i for i in switches("Karim") if i not in on]
assert not has("Karim") and len(off) == 2
step("Karim has two switches that are off. So he is **surely new**: show him.", picture("Karim", ("new", "done"), bad=off))
assert has("Lucas")
step("Lucas is new too, but others turned on his three. **He is left out.**", picture("Lucas", ("seen?", "bad")))
