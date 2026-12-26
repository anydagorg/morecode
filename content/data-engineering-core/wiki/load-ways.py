"""One day's three orders loaded three ways: append, replace the day, merge. Then the same with a file
of only the changed orders, which is where replacing and merging part."""

from visuals import at, scene, step

BEFORE = [("5101", "placed"), ("5102", "placed")]
FULL = [("5101", "shipped"), ("5102", "placed"), ("5103", "placed")]
CHANGED = [("5101", "shipped"), ("5103", "placed")]
ORDERS = ["5101", "5102", "5103"]
# The places of the table after a load: each order once, then the two that appending adds again.
SLOTS = [*ORDERS, "5101", "5102"]


def append(table, file):
    return table + file


def replace(table, file):
    return list(file)


def merge(table, file):
    return sorted((dict(table) | dict(file)).items())


assert sorted(order for order, _ in append(BEFORE, FULL)) == sorted(SLOTS)
assert replace(BEFORE, FULL) == merge(BEFORE, FULL) == FULL
assert dict(replace(BEFORE, CHANGED)).keys() == {"5101", "5103"}
assert merge(BEFORE, CHANGED) == FULL

# Three columns of rows: the table before, the file, the table after.
X = {"before": (90, 56), "file": (340, 170), "after": (590, 284)}
TOP, GAP = 70, 60
s = scene(wide=(680, 340), narrow=(340, 340))
for column, name, orders in (("before", "table before", ORDERS[:2]), ("file", "the file", ORDERS), ("after", "table after", SLOTS)):
    wide, narrow = X[column]
    s.part(f"head_{column}", "none", (wide, 18), (narrow, 18), name=name)
    for n, order in enumerate(orders):
        y = TOP + GAP * n
        s.part(f"{column}{n}", "block", at(wide, y, size=(160, 52)), at(narrow, y, size=(106, 52)), name=f"order {order}")


def places(table):
    """The row in each place of the table after, the first row of an order in its first place."""
    left = list(table)
    held = []
    for order in SLOTS:
        row = next((row for row in left if row[0] == order), None)
        if row:
            left.remove(row)
        held.append(row)
    assert not left
    return held


def show(say, file, table, written=()):
    held = dict(file)
    values = {f"before{n}": status for n, (_, status) in enumerate(BEFORE)}
    values |= {f"file{n}": held.get(order, "not in it") for n, order in enumerate(ORDERS)}
    values |= {f"after{n}": row[1] if row else "no row" for n, row in enumerate(places(table))}
    filled = {f"file{n}": int(order in held) for n, order in enumerate(ORDERS)}
    step(say, s.draw(values=values, filled=filled | {f"after{n}": 1 for n in written}))


show("The table has two of Monday's orders. Tonight's file has **all** of Monday's orders, as they are now.", FULL, BEFORE)
show("**Append** adds every row of the file. Orders 5101 and 5102 are now in the table **twice**.", FULL, append(BEFORE, FULL), written=[2, 3, 4])
show("Start again. **Replace** deletes Monday's rows and writes the file: three orders, each once.", FULL, replace(BEFORE, FULL), written=[0, 1, 2])
show("Or **merge**, row by row: 5101 is changed, 5103 is added, 5102 is the same. Each order once, too.", FULL, merge(BEFORE, FULL), written=[0, 2])
show("But if the file has only what **changed**, replacing Monday loses order 5102.", CHANGED, replace(BEFORE, CHANGED), written=[0, 2])
show("**Merging** that file keeps 5102. Replace needs every row of what it replaces, merge doesn't.", CHANGED, merge(BEFORE, CHANGED), written=[0, 2])
