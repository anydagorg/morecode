"""The pads in Lisbon over a week of evenings: which question takes which sum."""

from visuals import column, records, still

DAYS = ["Mon 9", "Tue 10", "Wed 11", "Thu 12", "Fri 13", "Sat 14", "Sun 15"]
LEFT = [31, 20, 12, 0, 0, 48, 43]
assert len(DAYS) == len(LEFT) == 7
assert sum(LEFT) == 154 and sum(LEFT) / 7 == 22 and LEFT.count(0) == 2 and LEFT[-1] == 43

still(
    "Pads in Lisbon from 9 to 15 November. Four questions have an answer in this column, and the sum is not one of them.",
    column(records(["evening", "left"], list(zip(DAYS, LEFT)), now=[3, 4]), title="Seven evenings"),
    column(
        records(
            ["question", "take", "pads"],
            [["left on Sunday?", "last", LEFT[-1]], ["on average?", "154 / 7", sum(LEFT) // 7], ["at worst?", "lowest", min(LEFT)], ["evenings without?", "count", LEFT.count(0)], ["all week?", "sum", sum(LEFT)]],
            done=[0, 1, 2, 3], bad=4,
        ),
        title="Five questions",
        note="154 pads were never there. A pad that stays on the shelf is counted again every evening.",
    ),
)
