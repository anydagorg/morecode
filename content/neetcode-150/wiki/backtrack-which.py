"""A still drawing: what the answers of the three techniques look like, one to a column."""

from visuals import array, column, still, table

items = [1, 2, 3]
groups = [[0, 1], [0, 2], [1, 2]]
orders = [[1, 2, 3], [2, 1, 3], [3, 1, 2]]
assert all(sorted(order) == items for order in orders)

letters = ["lex", "ser", "ont"]
path = [(1, 1), (0, 1), (0, 0), (1, 0)]
assert "".join(letters[r][c] for r, c in path) == "eels"

still(
    "Find the picture that looks like the answers you need, in green.",
    column(
        *(array(items, done=group) for group in groups),
        title="Subsets",
        note="Some items. Their order is free.",
    ),
    column(
        *(array(order, done=range(3)) for order in orders),
        title="Permutations",
        note="Every place filled. The order matters.",
    ),
    column(
        table([list(line) for line in letters], rows=range(3), cols=range(3), done=path),
        title="Search on a board",
        note="A path, or pieces, on a grid.",
    ),
)
