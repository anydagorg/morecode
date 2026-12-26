"""The pads in Lisbon on Thursday, as movements and as two evenings."""

from visuals import column, records, still

WED, MOVES = 12, [("10:15", "sold", -5), ("13:05", "sold", -4), ("17:42", "sold", -3)]
THU = WED + sum(pieces for *_, pieces in MOVES)
assert THU == 0 and MOVES[-1][-1] == -3  # the 3 pads of receipt 417

still(
    "Pads in Lisbon. Three movements lead from Wednesday evening to Thursday evening: 12 − 5 − 4 − 3 = 0.",
    column(
        records(["Thursday", "what", "pieces"], [[time, what, f"−{-pieces}"] for time, what, pieces in MOVES]),
        title="stock_moves",
        note="A row for each movement. The last one is receipt 417.",
    ),
    column(
        records(["evening", "product", "left"], [["Wed 11 Nov", "pad", WED], ["Thu 12 Nov", "pad", THU]], now=1),
        title="stock_evenings",
        note="A row for each product, place and evening, even with none left.",
    ),
)
