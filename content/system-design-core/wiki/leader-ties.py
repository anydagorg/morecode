"""Kofi and Zoe both have 12,500 points: three ways to order them."""

from datetime import datetime, timezone

from visuals import column, records, still

END = datetime(2027, 4, 1, tzinfo=timezone.utc)
POINTS, ROOM = 12_500, 10**7
reached = {"Kofi": datetime(2027, 3, 24, 20, 14, tzinfo=timezone.utc), "Zoe": datetime(2027, 3, 24, 20, 31, tzinfo=timezone.utc)}
left = {name: int((END - when).total_seconds()) for name, when in reached.items()}
assert left == {"Kofi": 618_360, "Zoe": 617_340}
assert 31 * 86_400 < ROOM
number = {name: POINTS * ROOM + seconds for name, seconds in left.items()}
assert number["Kofi"] == 125_000_618_360 and number["Kofi"] > number["Zoe"]
# A score is a double: whole numbers are exact up to 2**53.
assert 100_000 * ROOM < 2**53
by_name = sorted(reached, reverse=True)
assert by_name == ["Zoe", "Kofi"]
first = sorted(reached, key=number.get, reverse=True)

still(
    "Kofi reached 12,500 points at 20:14 and Zoe at 20:31. Who is ahead?",
    column(
        records(["#", "Player", "Points"], [(f"{i}.", name, f"{POINTS:,}") for i, name in enumerate(by_name, 1)]),
        title="By name", note="What Redis does with equal scores. Read from the top, Z comes before K.",
    ),
    column(
        records(["#", "Player", "Points"], [("1.", name, f"{POINTS:,}") for name in first]),
        title="The same place", note="Count the players with more points, and add one. Easy to explain.",
    ),
    column(
        records(["#", "Player", "Time"], [(f"{i}.", name, f"{reached[name]:%H:%M}") for i, name in enumerate(first, 1)], now=0),
        title="First to get there", note="Kofi got there 17 minutes before Zoe. This is our choice.",
    ),
)
