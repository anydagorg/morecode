"""The table of two sides: a matrix turned in place, by two mirrors."""

from visuals import play, show, table


def rotate(grid):
    n = len(grid)
    show(
        "Turn this square a quarter to the right, without a second one. Two mirrors do it. First swap across the "
        "diagonal from `a` to `i`.",
        draw(grid),
    )
    for r in range(n):
        for c in range(r + 1, n):
            a, b = grid[r][c], grid[c][r]
            grid[r][c], grid[c][r] = b, a
            show(
                f"Swap `{a}` and `{b}`: row {r}, column {c} with row {c}, column {r}."
                + (
                    " Only cells above the diagonal start a swap, or each pair would be swapped back."
                    if (r, c) == (0, 2)
                    else ""
                ),
                draw(grid, now=[(r, c), (c, r)]),
            )
    if n == 3:  # hide
        assert ["".join(line) for line in grid] == ["adg", "beh", "cfi"]  # hide
        show(
            "Each row is now a column: `a b c` goes down the first one. It should be the last one, so mirror every row.",
            draw(grid, open=[(r, 0) for r in range(n)]),
            at="for row",
        )
    for row in grid:
        i = grid.index(row)  # hide
        row.reverse()
        show(
            f"Reverse row {i}: `{row[0]}` and `{row[-1]}` change places, and `{row[1]}` stays.",
            draw(grid, now=[(i, 0), (i, n - 1)]),
            at=["for row", "row.reverse"],
        )


def draw(grid, **state):
    return table(grid, range(len(grid)), range(len(grid)), **state)


grid = [list("abc"), list("def"), list("ghi")]
turned = [list(line) for line in zip(*grid[::-1], strict=True)]
play(rotate, grid)
assert grid == turned
show(
    "Done. The first row, `a b c`, is now the last column, in green. Every cell moved at most twice, and nothing was copied "
    "to a second matrix.",
    draw(grid, done=[(r, 2) for r in range(3)]),
)
