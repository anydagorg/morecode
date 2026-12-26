"""A one-hot row times a table of embeddings picks out one row of the table."""

from visuals import column, grid, matrix, still

WORDS = ["cat", "dog", "mat"]
# One row for each word, three numbers for each.
TABLE = [[0.8, -0.4, 0.1], [0.7, -0.3, -0.2], [-0.5, 0.9, 0.3]]
ONE_HOT = [[0, 1, 0]]
row = [[sum(hot * TABLE[k][j] for k, hot in enumerate(ONE_HOT[0])) for j in range(3)]]

still(
    "A word as a row with a single 1, times the table, is that word's own row of the table. "
    "Negative numbers are the paler half of the key.",
    column(
        matrix(
            grid(ONE_HOT, "word", cols=WORDS, scale=(0, 1)),
            grid(TABLE, "table", rows=WORDS, cols=["a", "b", "c"], scale=(-1, 1), key=True),
            grid(row, "row", cols=["a", "b", "c"], scale=(-1, 1)),
            signs="×=",
        ),
        note="dog is the second word, so the product is the second row.",
    ),
)
