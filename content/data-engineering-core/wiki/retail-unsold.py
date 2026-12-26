"""The inks that were on offer in Lisbon on Thursday and didn't sell, and whether there were any to sell."""

from visuals import records, step

INKS, SOLD, STOCK = ["blue", "red", "green", "gold"], {"blue": 9, "red": 4}, {"blue": 23, "red": 26, "green": 0, "gold": 6}
unsold = [ink for ink in INKS if ink not in SOLD]
assert unsold == ["green", "gold"] and [STOCK[ink] for ink in unsold] == [0, 6]
at = [INKS.index(ink) for ink in unsold]


def table(offered=True, sold=False, stock=False, **marks):
    rows = [[ink, "yes" if offered else "…", (SOLD.get(ink, "no row") if sold else "…"), (STOCK[ink] if stock else "…")] for ink in INKS]
    return records(["ink", "on offer", "sold", "in stock"], rows, **marks)


step("Ink week in Lisbon. The table `offers` says **what was on offer** on Thursday; four of the inks are here.", table(focus="on offer"))
step("`shop_sales` has rows for **blue and red**. For the other two it has nothing, not even a zero.", table(sold=True, focus="sold", done=[0, 1]))
step("On offer, minus sold: **green and gold didn't sell**. `shop_sales` alone could never say so.", table(sold=True, focus="sold", now=at))
step("Why? On Wednesday evening **green had run out**. Gold was there, and nobody bought it.", table(sold=True, stock=True, focus="in stock", now=at))
