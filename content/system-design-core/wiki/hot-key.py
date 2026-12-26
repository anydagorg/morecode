"""One node with a key everyone reads, and the same key on three nodes."""

from visuals import at, column, scene, still

NODES = [60, 160, 260]


def nodes(title, copies):
    s = scene(wide=(320, 226))
    for n, x in enumerate(NODES):
        s.part(f"n{n}", "cache", at(x, 154, badge=(0, 52)), note="copy" if copies else None)
    wires = []
    for i in range(6):
        x = 35 + i * 50
        to = NODES[i // 2] + (12 if i % 2 else -12) if copies else 160 + (i - 2.5) * 9
        s.part(f"p{i}", "person", at(x, 26, 0.5))
        s.wire(f"w{i}", f"p{i}", "n1", points=[(x, 50), (x, 70), (to, 118)])
        wires.append(f"w{i}")
    if copies:
        return column(s.draw(now=wires, filled={"n0": 1, "n1": 1, "n2": 1}), title=title)
    overload = {"n1": ("overload", "bad")}
    return column(s.draw(bad=["n1", *wires], filled={"n1": 3}, badges=overload), title=title)


still(
    "Everyone opens `user:taylorswift` at the same time.",
    nodes("One copy", copies=False),
    nodes("A copy on each node", copies=True),
)
