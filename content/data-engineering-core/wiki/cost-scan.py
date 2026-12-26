"""The same question asked of a year of clicks, billed by the bytes read from its files."""

from visuals import bars, step

PRICE = 5  # € for a TB read, assumed
YEAR = 394  # GB of the year's clicks as Parquet: 10 columns of about the same size, a folder a day
TWO = YEAR * 2 / 10  # 2 of the 10 columns
DAY = TWO / 365  # one day's folder of them
assert (round(TWO), round(DAY * 1000)) == (79, 216)
COST = [round(gb * PRICE / 1000, 3) for gb in (YEAR, TWO, DAY)]
assert COST == [1.97, 0.394, 0.001]
HOURLY = 24 * 30  # runs a month of a report that runs every hour
assert round(HOURLY * COST[0]) == 1418 and HOURLY * DAY * PRICE / 1000 < 1

NAMES = ["All columns, the whole year", "2 columns, the whole year", "2 columns, one day's folder"]
READ = [(YEAR, "394 GB: €1.97"), (TWO, "79 GB: €0.39"), (DAY, "0.22 GB: €0.001")]
ICONS = ["table", "table", "file"]


def show(say, run, now=None):
    found = []
    for i, (name, (gb, text)) in enumerate(zip(NAMES, READ, strict=True)):
        mark = "now" if i == now else None
        found.append((name, gb, text, ICONS[i], mark) if i < run else (name, 0, "not run", ICONS[i]))
    step(say, bars(*found))


show("A year of clicks, **394 GB**, at an assumed €5 a TB read. `SELECT *` reads **all** of it.", 1, now=0)
show("Name the **2 columns** you need, of 10: the other 8 are never read.", 2, now=1)
show("Filter on the day, which names the folder, and **one folder** of 365 is read.", 3, now=2)
