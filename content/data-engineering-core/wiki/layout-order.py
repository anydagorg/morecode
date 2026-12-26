"""Four files of the same sixteen clicks, in three orders, with the lowest and highest value of each."""

from visuals import column, records, still

NAMES = ["Ana", "Ben", "Cleo", "Dan"]
PRODUCTS = ["card", "ink", "pad", "pen"]
CLICKS = [(who, what) for who in range(4) for what in range(4)]  # sixteen clicks: everyone, everything


def files(order):
    return [order[i : i + 4] for i in range(0, 16, 4)]


def z_value(click):
    """The bits of customer and product in turn: the Z-order curve."""
    who, what = click
    return sum((((who >> bit) & 1) << (2 * bit + 1)) | (((what >> bit) & 1) << (2 * bit)) for bit in range(2))


ARRIVED = files([(who, (who + k) % 4) for k in range(4) for who in range(4)])  # every file has every customer and product
BY_CUSTOMER = files(sorted(CLICKS))
Z_ORDER = files(sorted(CLICKS, key=z_value))


def span(file, at, words):
    low, high = min(row[at] for row in file), max(row[at] for row in file)
    return words[low] if low == high else f"{words[low]}–{words[high]}"


def read(layout, at, wanted):
    """The files whose range holds the value."""
    return [i for i, file in enumerate(layout) if min(r[at] for r in file) <= wanted <= max(r[at] for r in file)]


CLEO, PEN = NAMES.index("Cleo"), PRODUCTS.index("pen")
for layout in (ARRIVED, BY_CUSTOMER, Z_ORDER):
    assert sorted(sum(layout, [])) == CLICKS
assert [len(read(ARRIVED, 0, CLEO)), len(read(ARRIVED, 1, PEN))] == [4, 4]
assert [len(read(BY_CUSTOMER, 0, CLEO)), len(read(BY_CUSTOMER, 1, PEN))] == [1, 4]
assert [len(read(Z_ORDER, 0, CLEO)), len(read(Z_ORDER, 1, PEN))] == [2, 2]


def side(layout, title, note):
    rows = [[span(file, 0, NAMES), span(file, 1, PRODUCTS)] for file in layout]
    return column(records(["customers", "products"], rows), title=title, note=note)


still(
    "The same 16 clicks in 4 files, a row for each file. A query reads a file only if the value it wants lies between the file's lowest and highest.",
    side(ARRIVED, "As they arrived", "Cleo: 4 files of 4. Pen: 4 of 4."),
    side(BY_CUSTOMER, "Sorted by customer", "Cleo: 1 file of 4. Pen: 4 of 4."),
    side(Z_ORDER, "Z-order by both", "Cleo: 2 files of 4. Pen: 2 of 4."),
)
