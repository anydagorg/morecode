"""Machines 7 and 12 compare hashes, from the top down, to find the one stretch that differs."""

from visuals import at, go, scene, step

KEYS, LEVELS = 1_000_000, 10
leaves = 2**LEVELS
in_leaf = KEYS / leaves
hashes = 1 + 2 * LEVELS  # the top one, then two at each level
assert (leaves, round(in_leaf, -3), hashes) == (1024, 1000, 21)
assert KEYS * 2_000 == 2 * 10**9 and round(in_leaf * 2_000, -6) == 2 * 10**6

box, small = (148, 56), (136, 56)
s = scene(wide=(680, 388), narrow=(340, 388))
s.part("a0", "block", at(340, 34, size=box), at(170, 34, size=small), name="1M keys")
WIDE = {"a1": (230, 134), "b1": (450, 134), "a2": (340, 234), "b2": (560, 234), "a3": (230, 354), "b3": (450, 354)}
NAMES = {1: "500,000 keys", 2: "250,000 keys", 3: "1,000 keys"}
for id, (x, y) in WIDE.items():
    s.part(id, "block", at(x, y, size=box), at(84 if id[0] == "a" else 256, y, size=small), name=NAMES[int(id[1])])


def fork(top, x, small_x, y, level, label=None):
    for side in "ab":
        end = WIDE[f"{side}{level}"][0]
        near = 84 if side == "a" else 256
        first = x + (-24 if side == "a" else 24)
        near_first = small_x + (-24 if side == "a" else 24)
        s.wire(
            f"{side}w{level}", top, f"{side}{level}", label=label if side == "b" else None, label_at=(290, 309),
            points=[(first, y + 36), (first, y + 50), (end, y + 50), (end, y + WIDE[f'a{level}'][1] - y - 36)],
            narrow={"label_at": (120, 309), "points": [(near_first, y + 36), (near_first, y + 50), (near, y + 50), (near, WIDE[f'a{level}'][1] - 36)] if near_first != near else [(near, y + 36), (near, WIDE[f'a{level}'][1] - 36)]},
        )


fork("a0", 340, 170, 34, 1)
fork("b1", 450, 256, 134, 2)
fork("a2", 340, 84, 234, 3, "8 levels more")

rows = [["a1", "b1", "aw1", "bw1"], ["a2", "b2", "aw2", "bw2"], ["a3", "b3", "aw3", "bw3"]]
found = {"a0": ("differs", "bad"), "a1": "same", "b1": ("differs", "bad"), "a2": ("differs", "bad"), "b2": "same", "a3": "same", "b3": ("differs", "bad")}


def seen(depth):
    """The answers down to a level; the ones below are not asked for yet."""
    return {id: found[id] if int(id[1]) <= depth else "?" for id in found}


bad = ["a0", "b1", "bw1", "a2", "aw2", "b3", "bw3"]


def upto(depth):
    return [id for id in bad if int(id[-1]) <= depth]


step(
    "Machines 7 and 12 share a million keys. Each one hashes them into a **tree**.",
    s.draw(values=seen(-1)),
)
step(
    "They compare the top hash. It **differs**, so some key does too.",
    s.draw(bad=upto(0), filled={"a0": 1}, values=seen(0)),
)
step(
    "One level down, one half is the same. **They never look at it again.**",
    s.draw(bad=upto(1), filled={"b1": 1}, values=seen(1)),
)
step(
    "The other half splits again, and only one part of it differs.",
    s.draw(bad=upto(2), filled={"a2": 1}, values=seen(2)),
)
step(
    f"Eight levels further down: **about 1,000 keys**, after {hashes} hashes compared.",
    s.draw(bad=upto(3), filled={"b3": 1}, values=seen(3)),
)
step(
    "They send 2 MB in place of 2 GB. **A tree finds a small difference fast.**",
    s.draw(values=seen(3) | {"b3": ("copied", "done")}, filled={"b3": 1}),
)
