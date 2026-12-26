"""Receipt 417 kept at three grains, with the rows of a day at each."""

from visuals import column, records, still

RECEIPTS, LINES, SHOPS, KINDS = 100_000, 300_000, 400, 450  # KINDS: different products that a shop sells in a day, an assumption
assert SHOPS * KINDS == 180_000 and LINES // SHOPS == 750
pads = [(n - n // 3) * 3 for n in (5, 4, 3)]  # the 12 pads sold in Lisbon that day at €3, 3 for the price of 2
assert pads == [12, 9, 6] and sum(pads) == 27
assert (6 * 15, 9 * 6) == (90, 54)  # 6 pens, and 9 blue inks at €6 in Ink week
assert sum([15, 12, 6]) == 33

still(
    "Receipt 417 at three grains. The line has the most rows, and answers the most questions.",
    column(
        records(["receipt", "€"], [["2-416", 9], ["2-417", 33], ["2-418", 21]], now=1),
        title="A row for each receipt", note="100,000 a day. No product, and no offer.",
    ),
    column(
        records(["item", "shop", "€"], [["pen", "Lisbon", 90], ["ink", "Lisbon", 54], ["pad", "Lisbon", sum(pads)]], now=2),
        title="A row for each item, shop, day", note="180,000 a day. No longer what was bought together.",
    ),
    column(
        records(["receipt", "item", "€"], [["2-417", "pen", 15], ["2-417", "ink", 12], ["2-417", "pad", 6]], done=[0, 1, 2]),
        title="A row for each line", note="300,000 a day. Product, offer and receipt.",
    ),
)
