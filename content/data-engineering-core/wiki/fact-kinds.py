"""Order 1042 in the three kinds of fact table: each sale, the stock of pens, and the order's own row."""

from visuals import column, records, still

PENS_SOLD, STOCK = 2, [50, 50, 48]  # pens in Berlin, evening by evening; the order leaves on 4 November
assert STOCK[1] - STOCK[2] == PENS_SOLD

still(
    "Order 1042 is placed on 2 November and leaves Berlin on the 4th. Three kinds of table tell of it.",
    column(
        records(["day", "item", "sold"], [["2 Nov", "pen", PENS_SOLD], ["2 Nov", "ink", 1], ["2 Nov", "pad", 4]]),
        title="Transaction", note="A row for each event, written once.",
    ),
    column(
        records(["day", "item", "stock"], [[f"{2 + i} Nov", "pen", left] for i, left in enumerate(STOCK)], now=2),
        title="Periodic snapshot", note="A row for each evening: stock. Two pens have left.",
    ),
    column(
        records(["no.", "start", "sent"], [["1042", "2 Nov", "4 Nov"], ["1043", "2 Nov", "3 Nov"], ["1044", "2 Nov", "—"]], now=0),
        title="Accumulating snapshot", note="A row for each order, changed as it moves.",
    ),
)
