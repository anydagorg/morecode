"""Vera in four systems, under four numbers, and the one row that puts them together."""

from datetime import date

from visuals import column, records, still

assert date(2026, 12, 14).weekday() == 0
KNOWS = [("web shop", "5521", "€64 of orders"), ("club card", "640", "€31 in shops"), ("newsletter", "302", "wants it"), ("help desk", "H-415", "ticket T-701")]
WEB, SHOPS = 64, 31
assert WEB + SHOPS == 95

still(
    "Monday 14 December 2026. Four systems each know a part of Vera Berg, under a number of their own.",
    column(records(["system", "number", "knows"], KNOWS), title="Four systems"),
    column(
        records(["customer 40", "Vera Berg"], [["bought", f"€{WEB + SHOPS}"], ["open ticket", "T-701"], ["newsletter", "yes"], ["made from", f"{len(KNOWS)} records"]], done=[0, 1, 2, 3]),
        title="One customer",
    ),
)
