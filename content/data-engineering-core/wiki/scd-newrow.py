"""Type 2: the old row is closed and a new one added, with a key of its own and the days it holds."""

from datetime import date

from visuals import records, step

FIRST, MOVED, NEVER = date(2024, 1, 1), date(2026, 12, 1), date(9999, 12, 31)
ROWS = [(140, "Paper", FIRST, MOVED), (5002, "Drawing", MOVED, NEVER)]
# `to` is the first day a row no longer holds, so the rows meet without a gap or an overlap.
assert ROWS[0][3] == ROWS[1][2]


def holds(day):
    return [key for key, _, start, end in ROWS if start <= day < end]


assert holds(date(2026, 11, 30)) == [140] and holds(date(2026, 12, 1)) == [5002]


def short(day):
    return "9999" if day == NEVER else f"{day.day} {day:%b %y}"


def shown(key, category, start, end):
    return [str(key), category, short(start), short(end)]


COLS = ["key", "category", "from", "to"]
NONE = ["—", "no row", "—", "—"]
open_row = [*ROWS[0][:3], NEVER]
step("The A5 pad has **one row**. `9999` stands for no end yet.", records(COLS, [shown(*open_row), NONE]))
step("On 1 December it moves. The old row gets an **end**: 1 Dec 26, which it no longer covers.", records(COLS, [shown(*ROWS[0]), NONE], now=0))
step("Then a **new row** is added, with a key of its own, 5002. It holds from that day.", records(COLS, [shown(*row) for row in ROWS], now=1))
step(
    "Two rows for one pad: **Paper** up to 30 November, **Drawing** from 1 December.",
    records(COLS, [shown(*row) for row in ROWS]),
)
