"""The table: a flood spreads over one island of a grid after another."""

from itertools import product

from visuals import play, show, table

land = [[1, 1, 1, 0, 1], [0, 1, 0, 0, 1], [1, 1, 0, 0, 0]]
counted = []


def sides(grid, r, c):
    """The squares above, below, to the left and to the right."""
    for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]):
            yield nr, nc


def islands(grid):
    seen, sizes = set(), []
    rows, cols = len(grid), len(grid[0])
    passed = []  # hide
    for start in product(range(rows), range(cols)):
        r, c = start
        if not grid[r][c] or start in seen:
            passed.append(start)  # hide
            continue
        seen.add(start)
        stack, size = [start], 0
        show(
            finds(passed, sizes),
            draw(stack),
            at=["seen.add(start)", "stack, size ="],
            **facts(stack, size, sizes),
        )
        passed.clear()  # hide
        while stack:
            cell = stack.pop()
            size += 1
            counted.append(cell)  # hide
            new = []  # hide
            for side in sides(grid, *cell):
                r, c = side
                if not grid[r][c] or side in seen:
                    continue
                seen.add(side)
                stack.append(side)
                new.append(side)  # hide
            show(
                spreads(cell, new, stack),
                draw(stack, cell),
                at=["cell = stack.pop", "size += 1", *(["stack.append"] if new else [])],
                **facts(stack, size, sizes),
            )
        sizes.append(size)
        show(
            f"Nothing waits any more, so this island is complete: {size} squares, in green.",
            draw(stack),
            at="sizes.append",
            **facts(stack, size, sizes),
        )
    islands.passed = passed  # hide
    return sizes


def finds(passed, sizes):
    if not passed:
        return "The first square is land, and it has not been seen. A flood starts here."
    assert [land[r][c] for r, c in passed] == [1, 1, 0] and len(sizes) == 1
    return (
        "Go on through the grid: two squares that were seen, then water. Then land that has not been "
        "seen, so a second flood starts."
    )


def spreads(cell, new, stack):
    """`now` and `open` look the same in a table, so the caption says where the flood is."""
    say = f"Take the square in row {cell[0]}, column {cell[1]}, and count it."
    if len(new) > 1:
        assert len(new) == 2
        return f"{say} Two land squares beside it are new. Both wait, in blue."
    if new:
        return f"{say} One land square beside it is new, so it waits, in blue."
    if stack:
        return f"{say} Nothing new beside it, but another square still waits."
    return f"{say} Nothing new beside it."


def draw(stack, cell=None):
    return table(
        land,
        rows=range(len(land)),
        cols=range(len(land[0])),
        open=stack,
        done=[at for at in counted if at != cell],
        now=cell,
    )


def facts(stack, size, sizes):
    return {
        "waiting": len(stack),
        "size": size,
        "islands": " ".join(map(str, sizes)) or "none",
    }


sizes = play(islands, land)
assert sizes == [6, 2] and len(counted) == len(set(counted)) == sum(map(sum, land))
again = [(r, c) for r, c in islands.passed if land[r][c]]
assert len(again) == 4
show(
    f"Two islands, the largest with {max(sizes)} squares. The walk through the grid met the other squares "
    "of both islands again later, and passed over them: each square is counted once.",
    draw([]),
    islands=" ".join(map(str, sizes)),
)
