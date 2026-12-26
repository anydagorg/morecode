"""Wednesday's live number against the books: most of the gap is time, and three orders are a fault."""

from visuals import records, step

PLACED, CANCELLED, AFTER, LOST, EACH = 44_000, 900, 120, 3, 25
books = PLACED - CANCELLED - AFTER
shown = PLACED - CANCELLED - LOST
same = shown - AFTER
assert (shown, same, books) == (43_097, 42_977, 42_980)
assert (shown * EACH, books * EACH, (shown - books) * EACH, LOST * EACH) == (1_077_425, 1_074_500, 2_925, 75)
HOUR = 1_800
ROWS = [("as shown", shown, books), ("at 02:00", same, books), ("14:00 hour", HOUR - LOST, HOUR), ("other hours", same - HOUR + LOST, books - HOUR)]
assert ROWS[3][1] == ROWS[3][2] == 41_180


def table(n, **marks):
    rows = [[name, f"{live:,}", f"{book:,}", f"{live - book:+,}".replace("-", "−") if live != book else "0"] for name, live, book in ROWS[:n]]
    return records(["Wednesday", "live", "books", "gap"], rows + [["…"] * 4] * (4 - n), **marks)


step("At midnight the screen said **43,097 orders**. The books of 02:00 say 42,980. Which is right?", table(1, now=0))
step("Both. 120 orders were cancelled after midnight, and **at 02:00** the live number is 42,977.", table(2, now=1))
step("At the same moment, **3 orders are missing**, €75. So compare the two hour by hour.", table(2, now=1))
step("All three are of 14:07. A new version of the job was started then, **at the wrong place** in the log.", table(4, now=2, done=3))
step("**The books win.** Wednesday is shown from them now, and the start of the job is repaired.", table(4, done=[1, 3], now=2))
