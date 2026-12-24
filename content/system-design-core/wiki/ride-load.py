"""Positions against ride requests, a second, at the evening peak."""

from visuals import bars, column, still

drivers, every = 2_000_000, 4
positions = drivers // every
rides, peak = 20_000_000, 4
average = rides / 86_400
asks = 1_000
assert positions == 500_000
assert round(average) == 231 and 0.9 * asks < average * peak < asks
assert positions / asks == 500

still(
    "The evening peak: 2M drivers are online, and each sends a position every 4 s.",
    column(
        bars(
            ("Positions", positions, "500,000 a second", "phone", "now"),
            ("What we plan for one memory node", 50_000, "50,000 a second", "cache"),
            ("People asking for a ride", asks, "1,000 a second", "person"),
        )
    ),
)
