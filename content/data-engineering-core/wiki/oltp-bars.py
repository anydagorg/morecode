"""One question on the app's database and on a warehouse. A disk reads 1 GB a second."""

from visuals import bars, step

SALES, VALUE, DISK, MACHINES = 100_000_000, 8, 1, 8  # GB a second
ALL, TWO = SALES * 20 * VALUE / 1e9, SALES * 2 * VALUE / 1e9
assert (ALL, TWO, TWO / MACHINES) == (16, 1.6, 0.2)

NAMES = ["App's database, 1 machine", "Warehouse, 1 machine", f"Warehouse, {MACHINES} machines"]


def asked(say, *times, now=None):
    step(
        say,
        bars(*((name, seconds or 0, text, None, "now" if i == now else None) for i, (name, (seconds, text)) in enumerate(zip(NAMES, times)))),
    )


NOT = (None, "not asked")
ROWS = (ALL / DISK, f"{ALL:g} s")
COLS = (TWO / DISK, f"{TWO / DISK:g} s")
MANY = (TWO / DISK / MACHINES, f"{TWO / DISK / MACHINES:g} s")
asked("**How many items did each country buy?** The app's database keeps each row whole, so it reads **all 16 GB**.", ROWS, NOT, NOT, now=0)
asked("A warehouse keeps each column apart. It reads `country` and `quantity` only: **1.6 GB**.", ROWS, COLS, NOT, now=1)
asked("It can also share the work: **8 machines** read 0.2 GB each, at the same time.", ROWS, COLS, MANY, now=2)
