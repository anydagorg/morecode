"""One evening, two answers: Tuesday's balance as it was known on each day."""

from visuals import column, records, still

ENTRIES = [("to Mon 14", "to Mon 14", 500), ("Tue 15", "Tue 15", -300), ("Tue 15", "Tue 15", -25), ("Fri 18", "Tue 15", 25)]
number = lambda day: int(day.split()[-1])  # noqa: E731


def tuesday(known):
    return sum(n for booked, counts, n in ENTRIES if number(counts) <= 15 and number(booked) <= known)


assert [tuesday(d) for d in (15, 16, 17, 18)] == [175, 175, 175, 200]
still(
    "Add up what counts for Tuesday or earlier, and was booked by the day you ask about.",
    column(records(["booked on", "counts for", "amount"], [[b, c, f"{'−' if n < 0 else '+'}€{abs(n)}"] for b, c, n in ENTRIES], now=3), title="entries of account 3308"),
    column(records(["known on", "Tuesday's balance"], [[d, f"€{tuesday(number(d))}"] for d in ("Tue 15", "Wed 16", "Thu 17", "Fri 18")], now=3), title="As known on…"),
)
