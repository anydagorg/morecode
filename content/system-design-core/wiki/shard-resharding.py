"""From 4 shards to 5 with hash % n: almost every user moves."""

from visuals import at, go, scene, step

HASHES = range(20)


def place(n):
    return {h: h % n for h in HASHES}


def held(where):
    return {f"s{i}": " ".join(str(h) for h in HASHES if where[h] == i) or "empty" for i in range(5)}


four, five = place(4), place(5)
moved = [h for h in HASHES if four[h] != five[h]]
assert len(moved) == 16
assert (four[4], five[4]) == (0, 4)
# Consistent hashing moves about one user in five, all of them to the new shard.
ring = {h: 4 if h >= 16 else h % 4 for h in HASHES}
assert [h for h in HASHES if ring[h] != four[h]] == [16, 17, 18, 19]
one = four | {4: 4}

s = scene(wide=(680, 236), narrow=(340, 392))
s.part("rule", "block", at(340, 36, size=(660, 62)), at(47, 196, size=(86, 380)), name="Shard =")
for i in range(5):
    x, y = 68 + i * 136, 42 + i * 77
    s.part(
        f"s{i}", "database", at(x, 142, 0.86, value=(0, 74)), at(132, y, 0.6, beside=True, value=(152, 0)),
        name=f"Shard {i}",
    )
    s.wire(f"w{i}", "rule", f"s{i}", points=[(x, 68), (x, 107)], narrow={"points": [(92, y), (111, y)]})


def ways(start, end, hashes):
    """The way of each user that moves, up to the eight that can be drawn at once."""
    return [go(f"-w{start[h]}", f"w{end[h]}") for h in hashes][:8]


step(
    "20 users with hashes 0 to 19. `hash % 4` puts 5 on each of shards 0 to 3.",
    s.draw(values={"rule": "hash % 4"} | held(four)),
)
step(
    "Shard 4 joins as the fifth, so the rule becomes `hash % 5`.",
    s.draw(now="s4", values={"rule": ("hash % 5", "now")} | held(four)),
)
step(
    "Take hash 4. `4 % 4` was 0, `4 % 5` is 4: it moves to shard 4.",
    s.draw(now=["w0", "w4"], back="w0", values={"rule": "hash % 5"} | held(one), moves=[go("-w0", "w4", tag="4")]),
)
step(
    "The others follow. **16 of the 20** have to move.",
    s.draw(
        bad=[f"w{i}" for i in range(5)], values={"rule": "hash % 5"} | held(five),
        moves=ways(one, five, [h for h in moved if h != 4]),
    ),
)
step(
    "With **consistent hashing**, only about 4 of the 20 would move.",
    s.draw(
        done=[f"w{i}" for i in range(5)], values={"rule": "ring"} | held(ring),
        moves=ways(four, ring, [16, 17, 18, 19]),
    ),
)
