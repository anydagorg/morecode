"""A narrow operation and a wide one on the same six sales: what each new partition is made from."""

from visuals import at, column, scene, still

SALES = [[4, 1], [3, 6], [2, 5]]  # how many of a product each sale has
big = [[n for n in part if n >= 3] for part in SALES]
flat = sorted(n for part in SALES for n in part)
ordered = [flat[i : i + 2] for i in range(0, 6, 2)]
assert big == [[4], [3, 6], [5]] and ordered == [[1, 2], [3, 4], [5, 6]]


def drawing(after):
    s = scene(wide=(320, 206))
    values = {}
    for i in range(3):
        y = 34 + i * 69
        s.part(f"a{i}", "block", at(62, y, size=(118, 58)), name=f"partition {i + 1}")
        s.part(f"b{i}", "block", at(258, y, size=(118, 58)), name=f"partition {i + 1}")
        values |= {f"a{i}": " · ".join(map(str, SALES[i])), f"b{i}": " · ".join(map(str, after[i]))}
    wires = sorted({(i, j) for i, part in enumerate(SALES) for j, new in enumerate(after) if set(part) & set(new)})
    for i, j in wires:
        s.wire(f"w{i}{j}", f"a{i}", f"b{j}", points=[(125, 34 + i * 69), (194, 34 + j * 69)])
    sources = [sum(to == j for _, to in wires) for j in range(3)]
    return sources, s.draw(values=values, filled={f"b{i}": 1 for i in range(3)}, now=[f"w{i}{j}" for i, j in wires])


one, narrow = drawing(big)
many, wide = drawing(ordered)
assert one == [1, 1, 1] and many == [2, 2, 2]
still(
    "Six sales, each with its quantity. The wires show which old partitions a new one is made from.",
    column(narrow, title="Narrow: keep 3 or more", note="Each new partition comes from one old one. Nothing moves."),
    column(wide, title="Wide: sort by quantity", note="Each new partition needs rows from several old ones: a shuffle."),
)
