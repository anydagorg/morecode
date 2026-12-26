"""A model that learned from the future looks good in the test, and is bad in the shop."""

from visuals import bars, column, still

LEAK, CLEAN = {"test": 94, "shop": 66}, {"test": 75, "shop": 74}
ORDERS, BASKETS = 36_000, 120_000
always_no = 100 - 100 * ORDERS // BASKETS
assert always_no == 70 and LEAK["shop"] < always_no < CLEAN["shop"]


def drawn(right, mark):
    return bars(("In the test, on old baskets", right["test"], f"{right['test']} of 100", "file"), ("In the shop, live", right["shop"], f"{right['shop']} of 100", "browser", mark))


still(
    "Right guesses, assumed. 3 in 10 baskets lead to an order, so always saying “no” is right 70 times in 100.",
    column(drawn(LEAK, "bad"), title="It learned with Tuesday's 4"),
    column(drawn(CLEAN, "done"), title="It learned with 3"),
)
