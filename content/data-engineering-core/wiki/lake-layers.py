"""Order 1042 in a lake's three layers: as it arrived, one clean row, and a table ready for a question."""

from datetime import date

from visuals import column, records, still

PLACED, ARRIVED = date(2026, 11, 2), date(2026, 11, 6)
DAYS = (ARRIVED - PLACED).days
assert DAYS == 4


def day(when):
    return f"{when.day} Nov"


still(
    "Order 1042 in three layers: rows as they arrived, one clean row, and a table for one question.",
    column(
        records(["from", "says"], [["shop", f"1042: {day(PLACED)}"], ["shop", "1042: P-31"], ["courier", f"P-31: {day(ARRIVED)}"]]),
        title="1. Raw",
        note="As it arrived: the day of the order, its parcel, and the courier's day for that parcel.",
    ),
    column(
        records(["order", "to door"], [["1042", "2–6 Nov"]], now=0),
        title="2. Cleaned",
        note="One row for each order, dates of one kind, joined to its parcel.",
    ),
    column(
        records(["country", "days"], [["DE", "3.8"], ["FR", "4.1"]]),
        title="3. Ready to use",
        note="Days from order to door, by country. These two averages are made up.",
    ),
)
