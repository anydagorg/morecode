"""Gold ink in Lisbon for a week: a row for each evening, or one for each time it changed."""

from visuals import column, records, still

LEFT = [6, 6, 6, 6, 5, 5, 5]  # Monday 9 to Sunday 15 November; one bottle is sold on Friday
ranges = []
for day, left in enumerate(LEFT, start=9):
    if ranges and ranges[-1][2] == left:
        ranges[-1][1] = day
    else:
        ranges.append([day, day, left])
assert ranges == [[9, 12, 6], [13, 15, 5]]

still(
    "Gold ink in Lisbon for a week. One bottle is sold on Friday, and only then is there something new to write.",
    column(
        records(["evening", "left"], [[f"{day} Nov", left] for day, left in enumerate(LEFT, start=9)], now=4),
        title="A row for each evening",
        note="7 rows, and 5 of them repeat the one before.",
    ),
    column(
        records(["from", "to", "left"], [[f"{a} Nov", f"{b} Nov", left] for a, b, left in ranges], now=1),
        title="A row for each change",
        note="2 rows. Wednesday the 11th lies in the first.",
    ),
)
