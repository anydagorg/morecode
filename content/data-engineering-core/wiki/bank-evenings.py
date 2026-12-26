"""Account 3308 on four evenings: what came in and went out, and what was left."""

from datetime import date

from visuals import column, records, still

assert date(2026, 9, 14).weekday() == 0
MOVED = {"Tue 15": [-300, -25], "Wed 16": [], "Thu 17": [1_900]}
left, rows = 500, [["Mon 14", "…", "€500"]]
for day, amounts in MOVED.items():
    left += sum(amounts)
    rows.append([day, f"{'+' if sum(amounts) > 0 else '−'}€{abs(sum(amounts)):,}" if amounts else "nothing", f"€{left:,}"])
assert [row[2] for row in rows] == ["€500", "€175", "€175", "€2,075"]

still(
    "Ida's account, number 3308. It has a balance on Wednesday too, a day on which nothing happened.",
    column(records(["evening", "in and out", "balance"], rows, focus="balance", now=2)),
)
