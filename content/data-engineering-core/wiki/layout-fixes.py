"""One slow query, fixed one thing at a time: what each change saves, at assumed speeds."""

from math import ceil

from visuals import bars, step

A_DAY = 100 * 86_400  # clicks
JSON = A_DAY * 365 * 500
PARQUET = JSON / 4
DAYS, COLUMNS, USED = 90, 10, 3  # the query: 90 days, by product and the customer's country
DISKS, NET, OPEN, CORES, SPEED = 10e9, 12.5e9, 0.01, 160, 100e6  # cluster disks and network, a file, a core
SHUFFLED = A_DAY * DAYS * 16 + 2_000_000 * 20  # clicks' two columns of the join, and those of `customers`
CUSTOMERS = 2_000_000 * 20
FILES_A_DAY, LOADS = 10, 288


def seconds(read, files, join):
    return read / DISKS + files * OPEN / CORES + join


shuffled = SHUFFLED / DISKS + 0.9 * SHUFFLED / NET + SHUFFLED / (CORES * SPEED)  # write, send, sort and join
copied = 10 * CUSTOMERS / NET
year_files, days_files = FILES_A_DAY * LOADS * 365, FILES_A_DAY * LOADS * DAYS
compact = ceil(PARQUET / 365 / 135e6) * DAYS
assert (year_files, days_files, compact) == (1_051_200, 259_200, 720)
assert round(SHUFFLED / 1e9, 1) == 12.5 and CUSTOMERS == 40e6

times = [
    seconds(JSON, year_files, shuffled),
    seconds(PARQUET * USED / COLUMNS, year_files, shuffled),
    seconds(PARQUET * DAYS / 365 * USED / COLUMNS, days_files, shuffled),
    seconds(PARQUET * DAYS / 365 * USED / COLUMNS, days_files, copied),
    seconds(PARQUET * DAYS / 365 * USED / COLUMNS, compact, copied),
]
assert [round(t) for t in times] == [226, 80, 22, 19, 3]

NAMES = [("As it is: JSON", "file"), ("+ columns: Parquet", "table"), ("+ folders by day", "table"), ("+ copy the small table", "queue"), ("+ compaction", "table")]
TEXTS = ["226 s", "80 s", "22 s", "19 s", "3 s"]


def show(say, upto):
    step(say, bars(*[(name, round(times[i]) if i <= upto else 0, TEXTS[i] if i <= upto else "to come", icon, "done" if i == upto else None) for i, (name, icon) in enumerate(NAMES)]))


show("The clicks of 90 days, by product and the customer's country, take **226 seconds**.", 0)
show("Store them as **Parquet**, and read 3 columns of 10: 80 seconds.", 1)
show("Put each **day in its folder**, and read 90 days of 365: 22 seconds.", 2)
show("**Copy** 40 MB of customers, in place of shuffling 12.5 GB: 19 seconds.", 3)
show("**Compact**: 720 files to open in place of 259,200. Now it takes 3 seconds.", 4)
