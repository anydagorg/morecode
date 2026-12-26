"""Visitors of three days, and of a week: the days add up to more people than there were."""

from visuals import bars, column, records, still

DAYS = {"Monday": {"Ella", "Omar"}, "Tuesday": {"Ella", "Lena"}, "Wednesday": {"Ella"}}
added, different = sum(map(len, DAYS.values())), len(set().union(*DAYS.values()))
assert (added, different) == (5, 3)
DAY, WEEK = 600_000, 2_400_000
assert DAY * 7 == 4_200_000

still(
    "Three people, yet the days add up to five. The shop's week, assumed: 2.4 million visitors, 4.2 million added up.",
    column(records(["day", "who came", "visitors"], [[day, ", ".join(sorted(who)), len(who)] for day, who in DAYS.items()]), title="Ella came three times"),
    column(bars(("Seven days added up", DAY * 7, "4,200,000", "table", "bad"), ("Different visitors", WEEK, "2,400,000", "person", "done")), title="A whole week"),
)
