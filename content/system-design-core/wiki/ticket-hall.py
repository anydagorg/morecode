"""One corner of the hall at three moments: seat B14 is held, free again, and sold."""

from visuals import column, still, table

ROWS, COLS = "ABC", range(12, 17)
HOLD = 10


def at_time(hour, minute):
    return hour * 60 + minute


# Who held each seat, from when, and when it was paid for, if it was.
STORY = {
    "A12": [(at_time(10, 1), at_time(10, 3))],
    "A13": [(at_time(10, 1), at_time(10, 3))],
    "A15": [(at_time(10, 3), at_time(10, 9))],
    "A16": [(at_time(10, 3), at_time(10, 9))],
    "B13": [(at_time(10, 2), at_time(10, 8))],
    "B14": [(at_time(10, 4), None), (at_time(10, 14.5), at_time(10, 17))],
    "B16": [(at_time(10, 15), None)],
    "C12": [(at_time(10, 6), at_time(10, 11))],
    "C13": [(at_time(10, 6), at_time(10, 11))],
    "C15": [(at_time(10, 12), at_time(10, 16))],
}


def status(seat, now):
    for start, paid in reversed(STORY.get(seat, [])):
        if paid is not None and paid <= now:
            return "sold"
        if start <= now < start + HOLD:
            return "held"
    return "free"


def corner(now):
    return [[status(f"{row}{col}", now) for col in COLS] for row in ROWS]


B14 = (ROWS.index("B"), COLS.index(14))
first, second, third = at_time(10, 4), at_time(10, 14), at_time(10, 17)
assert first + HOLD == second
assert [corner(now)[B14[0]][B14[1]] for now in (first, second, third)] == ["held", "free", "sold"]

still(
    "One corner of the hall, three times. Follow seat `B14`.",
    column(table(corner(first), ROWS, COLS, now=B14), title="10:04", note="Ines holds B14 for ten minutes."),
    column(table(corner(second), ROWS, COLS, open=B14), title="10:14", note="She hasn't paid, so it is free again."),
    column(table(corner(third), ROWS, COLS, done=B14), title="10:17", note="Jonas took it, and has paid."),
)
