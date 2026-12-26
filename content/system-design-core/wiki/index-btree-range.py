"""A B-tree answers `age > 25`: down to the first leaf, then along the leaves."""

from bisect import bisect_right

from visuals import Drawing, step

over = 25
# Each node: its keys, its column and row, and its children. All the leaves are in the last row.
NODES = {
    "root": ([40], 1.5, 0, ["low", "high"]),
    "low": ([25], 0.5, 1, ["a", "b"]),
    "high": ([55], 2.5, 1, ["c", "d"]),
    "a": ([18, 21], 0, 2, []),
    "b": ([25, 31], 1, 2, []),
    "c": ([40, 47], 2, 2, []),
    "d": ([55, 62], 3, 2, []),
}
leaves = [id for id, (_, _, _, children) in NODES.items() if not children]
for keys, _, _, children in NODES.values():
    assert keys == sorted(keys) and (not children or len(children) == len(keys) + 1)
links = list(zip(leaves, leaves[1:]))
s = Drawing(
    [{"id": id, "text": " ".join(map(str, keys)), "x": x, "y": y} for id, (keys, x, y, _) in NODES.items()],
    [(id, child) for id, (_, _, _, children) in NODES.items() for child in children] + links,
    directed=True,
)

# The way down: right of every key that is not over what is looked for.
path = ["root"]
while NODES[path[-1]][3]:
    keys, _, _, children = NODES[path[-1]]
    path.append(children[bisect_right(keys, over)])
assert path == ["root", "low", "b"]
found = [age for leaf in leaves for age in NODES[leaf][0] if age > over]
assert found == [31, 40, 47, 55, 62]
down = [("root", "low"), ("low", "b")]

step("A B-tree on `age`. Every node is sorted. Who is **over 25**?", s.draw())
step("Start at the root. 25 is under 40: go down on the low side.", s.draw(now=["root", down[0]]))
step("25 is not under 25: take the branch that starts at 25.", s.draw(now=["low", down[1]], open=["root", down[0]]))
step("The leaf with 25 is the start. The first match is right after it: **31**.", s.draw(now="b", open=["root", "low", *down]))
step(
    "The leaves are linked, so it just walks on: **40, 47**.",
    s.draw(now=["c", links[1]], done="b", open=["root", "low", *down]),
)
step(
    "Then **55, 62**. Five ages, already in order: nothing to sort.",
    s.draw(done=["b", "c", "d", *links[1:]], open=["root", "low", *down]),
)
