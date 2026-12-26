"""The shop adds a column with a default. New orders bring it, and old ones say nothing."""

from datetime import date

from visuals import records, step

assert date(2026, 11, 25).weekday() == 2
DEFAULT = "standard"


def table(shop, event, here, **marks):
    return records(["order", "shop has", "event", "here"], [[o, *cells] for o, *cells in zip(["9007", "9008"], shop, event, here)], **marks)


step("Wednesday, 09:59. The orders have no `speed` yet, and 9007 is an order of the day before.", table(["missing", "…"], ["none", "…"], ["missing", "…"]))
step(f"10:00. The shop adds `speed` for express delivery, by default **{DEFAULT}**. Old orders have it too.", table([DEFAULT, "…"], ["none", "…"], ["missing", "…"], now=0))
step("But **no event says so**. The log passes on changed rows, and no order was changed.", table([DEFAULT, "…"], ["none", "…"], ["missing", "…"], now=0))
step("10:20. Order 9008 is placed, **with express**. Its event brings the new column.", table([DEFAULT, "express"], ["none", "express"], ["missing", "waits"], now=1))
step("The column is added here. 9008 is right, and the **40 million orders** before it are empty.", table([DEFAULT, "express"], ["none", "express"], ["empty", "express"], now=0, done=1))
step("So **fill in the same default** here, once. Now both sides agree.", table([DEFAULT, "express"], ["none", "express"], [DEFAULT, "express"], done=[0, 1]))
