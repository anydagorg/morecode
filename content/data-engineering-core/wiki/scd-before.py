"""Type 3: the value before moves to a column of its own, and only one step back is kept."""

from visuals import column, records, still


def move(row, category):
    key, now, _ = row
    return (key, category, now)


once = move((140, "Paper", "—"), "Drawing")
twice = move(once, "School")
assert once == (140, "Drawing", "Paper") and twice == (140, "School", "Drawing")

COLS = ["key", "category", "before"]
still(
    "Type 3 keeps the row and its key, and puts the old value in a column of its own.",
    column(records(COLS, [once], now=0), title="After the move", note="A report can group by `category` or by `before`."),
    column(records(COLS, [twice], now=0), title="If it moved again", note="Paper is gone. One column holds one step back."),
)
