"""One ad's day, as it was counted at once and as the recount finds it."""

from visuals import column, records, still

FAST, REPEATS, LATE = 12_972, 14, 2
recount = FAST - REPEATS + LATE
assert recount == 12_960 == 3_000 * 86_400 // 20_000
assert recount * 0.5 == 6_480
assert (FAST - recount) * 0.5 == 6

still(
    "The bike shop's ad on 4 March. The recount replaces the first count.",
    column(
        records(
            ["Clicks of one day", "Count"],
            [
                ["First count (chart)", f"{FAST:,}"],
                ["Repeats, hours later", f"−{REPEATS}"],
                ["Came after closing", f"+{LATE}"],
                ["Recount (bill)", f"{recount:,}"],
            ],
            done=3, notes={3: "right"},
        )
    ),
)
