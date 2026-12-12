"""The table of two sides: the ways to reach each cell of a grid."""

from visuals import play, show, table


def count_paths(grid):
    rows, cols = len(grid), len(grid[0])
    paths = [[0] * cols for _ in range(rows)]
    paths[0][0] = 1
    show(
        "You move only right or down, and `#` is a wall. There is one way to be in the first corner: start there.",
        draw(grid, paths, (0, 0), now=(0, 0)),
    )
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "#":
                show(
                    "A wall. No path goes through it, so it gives nothing to the cells after it.",
                    draw(grid, paths, (r, c), now=(r, c)),
                    at=["if grid", "continue"],
                )
                continue
            if r > 0:
                paths[r][c] += paths[r-1][c]
            if c > 0:
                paths[r][c] += paths[r][c-1]
            if r or c:  # hide
                show(
                    arrives(grid, paths, r, c),
                    draw(grid, paths, (r, c), now=(r, c), arrows=ways(grid, r, c)),
                    at=["if r > 0", "if c > 0", *lines(r, c)],
                )
    count_paths.paths = paths  # hide
    return paths[-1][-1]


def lines(r, c):
    return (["paths[r-1][c]"] if r else []) + (["paths[r][c-1]"] if c else [])


def ways(grid, r, c):
    """Where the last move came from."""
    cells = [(r - 1, c)] if r else []
    cells += [(r, c - 1)] if c else []
    return [(cell, (r, c), None, "now") for cell in cells if grid[cell[0]][cell[1]] != "#"]


def arrives(grid, paths, r, c):
    total = paths[r][c]
    above = None if r == 0 else grid[r - 1][c] if grid[r - 1][c] == "#" else paths[r - 1][c]
    left = None if c == 0 else grid[r][c - 1] if grid[r][c - 1] == "#" else paths[r][c - 1]
    if above is None:
        if left == "#":
            return "The only way in would be through the wall, so no path gets here: 0."
        return f"In the first row you can only come from the left: {left}."
    if left is None:
        return f"In the first column you can only come from above: {above}."
    if "#" in (above, left):
        if left == "#":
            return f"There is a wall on the left, so every path comes from above: {above}."
        return f"There is a wall above, so every path comes from the left: {left}."
    assert total == above + left
    return (
        f"The last move came from above ({number(above)}) or from the left ({number(left)}): "
        f"{above} + {left} = {total}."
    )


def number(ways):
    return f"{ways} way{'' if ways == 1 else 's'}"


def draw(grid, paths, filled, **state):
    """The walls are there from the start."""
    cells = [
        ["#" if wall == "#" else paths[r][c] if (r, c) <= filled else None for c, wall in enumerate(line)]
        for r, line in enumerate(grid)
    ]
    return table(cells, range(len(grid)), range(len(grid[0])), **state)


grid = ["..#.", "....", ".#.."]
answer = play(count_paths, grid)
paths = count_paths.paths


def by_hand(r, c):
    """Every path, one by one."""
    if r == len(grid) or c == len(grid[0]) or grid[r][c] == "#":
        return 0
    return 1 if (r, c) == (2, 3) else by_hand(r + 1, c) + by_hand(r, c + 1)


assert answer == by_hand(0, 0)
show(
    f"The last corner, in green, is the answer: {answer} paths. Each cell was worked out once, from its "
    "neighbours above and on the left.",
    draw(grid, paths, (2, 3), done=(2, 3)),
)
