"""A second copy after the log was lost: it brings what is there, and says nothing of what is gone."""

from visuals import records, step

COPY = 950
HAD = {"9010": ("placed", 941), "9011": ("placed", 943)}
FOUND = {"9010": "shipped", "9012": "shipped"}  # the shop's table at 950
after = HAD | {order: (status, COPY) for order, status in FOUND.items()}
gone = [order for order, (_, position) in after.items() if position < COPY]
assert gone == ["9011"]
ORDERS = ["9010", "9011", "9012"]


def table(copy=False, merged=False, marked=False, **marks):
    rows = []
    for order in ORDERS:
        status, position = (after if merged else HAD).get(order, ("no row", "—"))
        if marked and order in gone:  # its delete is a change like any other, at the position of the copy
            status, position = "deleted", COPY
        rows.append([order, (FOUND.get(order, "not there") if copy else "…"), status, position])
    return records(["order", "new copy", "orders_now", "pos"], rows, **marks)


step("The reader was away so long that **the log it needed is gone**. Three orders changed meanwhile.", table())
step("A new copy starts, at **position 950**. It holds what the shop has now, so 9011 is not in it.", table(copy=True, now=1))
step("Merged, 9010 and 9012 are right. But 9011 **still says placed**: no change came to say otherwise.", table(copy=True, merged=True, done=[0, 2], now=1))
step("Everything in the copy is at 950 now. So an order **still below 950** is gone: write a delete for it.", table(copy=True, merged=True, marked=True, done=[0, 2], now=1))
step("The table is right again. **The steps in between are lost**, such as when 9012 was placed.", table(copy=True, merged=True, marked=True, done=[0, 1, 2]))
