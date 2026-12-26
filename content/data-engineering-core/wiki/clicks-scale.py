"""How many clicks arrive in a day, and how few visits and orders they make."""

from visuals import bars, column, still

SECOND, DAY = 100, 86_400
RESELLER, ROBOTS = 22, 8  # of the 100: a reseller's program, then other robots and what was sent twice
people = SECOND - RESELLER - ROBOTS
arrive, by_people, SESSION = SECOND * DAY, people * DAY, 6
sessions = by_people // SESSION
assert (arrive, by_people, sessions) == (8_640_000, 6_048_000, 1_008_000)
assert (round(arrive * 365 / 1e9, 2), round(by_people * 365 / 1e9, 1), sessions * 365) == (3.15, 2.2, 367_920_000)
assert (arrive * 500 / 1e9, round(arrive * 500 / 4 / 1e9, 2), round(arrive * 500 / 4 * 365 / 1e9)) == (4.32, 1.08, 394)
assert round(100 * 40_000 / sessions) == 4  # orders for 100 sessions

still(
    "A normal day. Of each 100 clicks, 22 come from a reseller's program and 8 from other robots or repeats: assumed.",
    column(
        bars(
            ("Clicks that arrive", arrive, "8,640,000", "browser"),
            ("Clicks by people", by_people, "6,048,000", "person"),
            ("Sessions, of 6 clicks on average", sessions, "1,008,000", "table", "now"),
            ("Orders", 40_000, "40,000", "database"),
        )
    ),
)
