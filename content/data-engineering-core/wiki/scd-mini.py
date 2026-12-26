"""A customer's spending band changes often, so it gets a small table that each sale points to."""

from itertools import product

from visuals import at, column, records, scene, still

SPEND = ["under €50", "€50 to €199", "€200 to €499", "€500 or more"]
ORDERS = ["once a year", "2 to 5 times", "6 times or more"]
BANDS = [(key, spend, orders) for key, (spend, orders) in enumerate(product(SPEND, ORDERS), 1)]
CUSTOMERS, CHANGES_A_YEAR = 2_000_000, 4  # assumed
assert len(BANDS) == 12 and CUSTOMERS * CHANGES_A_YEAR == 8_000_000

s = scene(wide=(680, 176), narrow=(340, 270))
s.part("sales", "block", at(130, 88, size=(196, 60)), at(170, 46, size=(220, 60)), name="one sale")
s.part("cust", "block", at(520, 46, size=(240, 60)), at(84, 196, size=(156, 60)), name="customer, 2M rows")
s.part("band", "block", at(520, 130, size=(240, 60)), at(256, 196, size=(156, 60)), name="band, 12 rows")
s.wire("c", "sales", "cust", points=[(236, 74), (310, 74), (310, 46), (392, 46)], narrow={"points": [(120, 84), (120, 120), (84, 120), (84, 162)]})
s.wire("b", "sales", "band", points=[(236, 102), (310, 102), (310, 130), (392, 130)], narrow={"points": [(220, 84), (220, 120), (256, 120), (256, 162)]})
still(
    "A band changes often. It gets a small table of its own, and each sale points to the band of its day.",
    column(
        s.draw(now="b", values={"sales": "two keys", "cust": "name, country", "band": "spend, frequency"}, filled={"band": 1}),
        note="Assumed: each customer changes band 4 times a year. As type 2, that is 8M new customer rows a year.",
    ),
    column(
        records(["key", "spend", "orders a year"], [BANDS[0], BANDS[1], BANDS[3], BANDS[11]]),
        title="4 of the 12 rows", note="4 spend bands × 3 for how often they order.",
    ),
)
