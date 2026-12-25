"""Three sales on disk, row by row and column by column. The quantities are the full squares."""

from visuals import at, column, scene, still

COLS = ["sale", "country", "product", "quantity"]
SALES = [("1", "DE", "pen", "2"), ("2", "FR", "ink", "1"), ("3", "DE", "pad", "4")]
WANTED = COLS.index("quantity")


def disk(title, note, order):
    """`order` is each value's (row, column), as the disk has them, a list for each line drawn."""
    s = scene(wide=(320, len(order) * 62 + 4))
    values, full = {}, {}
    for y, line in enumerate(order):
        left = 160 - (len(line) - 1) * 39
        for x, (r, c) in enumerate(line):
            id = f"v{r}{c}"
            s.part(id, "block", at(left + x * 78, 33 + y * 62, size=(74, 54)), name=COLS[c])
            values[id] = SALES[r][c]
            if c == WANTED:
                full[id] = 1
    flat = [cell for line in order for cell in line]
    spots = [i for i, (_, c) in enumerate(flat) if c == WANTED]
    return spots, column(s.draw(values=values, filled=full), title=title, note=note)


rows, columns = range(len(SALES)), range(len(COLS))
apart, by_row = disk("Row store", "All of sale 1, then all of sale 2. The quantities are apart.", [[(r, c) for c in columns] for r in rows])
together, by_column = disk("Column store", "All the countries, then all the products. A sale is apart.", [[(r, c) for r in rows] for c in columns])
assert apart == [3, 7, 11] and together == [9, 10, 11]
still("The same three sales on disk, line after line. The full squares are the `quantity` column.", by_row, by_column)
