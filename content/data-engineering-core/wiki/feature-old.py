"""How old each value is at 14:20, and how old it may be."""

from visuals import column, records, still

HOUR, DAY = 60, 24 * 60
VALUES = [("orders", 11 * HOUR + 50, "12 h", 2 * DAY, "2 days", "3"), ("clicks", 1, "1 min", 10, "10 min", "3"), ("returns", 3 * DAY + 11 * HOUR + 50, "3 days", 2 * DAY, "2 days", "1")]
rows = [[name, age, limit, value if minutes <= most else "unknown"] for name, minutes, age, most, limit, value in VALUES]
assert [r[3] for r in rows] == ["3", "3", "unknown"]

still(
    "Tuesday, 14:20. The job for returns has failed since Sunday, so its value is Saturday's and too old to use.",
    column(records(["feature", "age", "limit", "read as"], rows, now=2, focus="read as"), title="Iris's values in the online store"),
)
