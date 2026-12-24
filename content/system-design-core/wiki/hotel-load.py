"""Bookings against looks, a second."""

from visuals import bars, column, still

DAY = 86_400
HOTELS, ROOMS, FULL, NIGHTS, LOOKS = 1_200, 120, 0.75, 2, 500
bookings = HOTELS * ROOMS * FULL / NIGHTS
assert HOTELS * ROOMS == 144_000
assert bookings == 54_000
a_second = bookings / DAY
peak = 10 * a_second
looks = LOOKS * peak
assert round(a_second, 1) == 0.6
assert round(peak) == 6
assert round(looks, -2) == 3_100

still(
    "54,000 bookings a day in 1,200 hotels, ten times as many at the peak.",
    column(
        bars(
            ("Bookings", a_second, "0.6 a second", "key"),
            ("Bookings, at the peak", peak, "6 a second", "key", "now"),
            ("Looks, at the peak", looks, "3,100 a second", "browser"),
        )
    ),
)
