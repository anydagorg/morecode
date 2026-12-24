"""Orders against looks, a second."""

from visuals import bars, column, still

DAY = 86_400
orders, looks_each, peak = 3_000_000, 100, 5
a_second = orders / DAY
assert round(a_second) == 35
assert round(a_second * peak, -1) == 170
assert round(a_second * peak * looks_each, -3) == 17_000

still(
    "3M orders a day, at the evening peak. We assume 100 looks for each order.",
    column(
        bars(
            ("Orders", a_second * peak, "170 a second", "file"),
            ("Looks", a_second * peak * looks_each, "17,000 a second", "phone", "now"),
        )
    ),
)
