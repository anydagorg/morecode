"""Results that come in against looks at the board, a second."""

from visuals import bars, column, still

DAY = 86_400
players, races, looks, times = 10_000_000, 5, 2, 10
results = players * races
views = results * looks
assert (results, views) == (50_000_000, 100_000_000)
assert round(results / DAY, -2) == 600 and round(views / DAY, -2) == 1_200
peak_results, peak_views = times * 600, times * 1_200
assert (peak_results, peak_views) == (6_000, 12_000)

still(
    "10M players a day, 5 races each, 2 looks a race. The peak is 10 times higher.",
    column(
        bars(
            ("Results a second", results / DAY, "600", "server"),
            ("Results at the peak", peak_results, "6,000", "server"),
            ("Looks at the peak", peak_views, "12,000", "phone", "now"),
        )
    ),
)
