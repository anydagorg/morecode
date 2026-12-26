"""What one query reads from a year of clicks, in three layouts."""

from visuals import bars, column, still

JSON = 100 * 86_400 * 365 * 500  # a year of clicks as lines of JSON
PARQUET = JSON / 4  # in a column format: a quarter, assumed
DAY = PARQUET / 365
COLUMNS, USED = 10, 2  # the query needs the time and the product
columns = PARQUET * USED / COLUMNS
day = DAY * USED / COLUMNS
assert round(JSON / 1e12, 1) == 1.6 and round(PARQUET / 1e9) == 394 and round(DAY / 1e9, 2) == 1.08
assert round(columns / 1e9) == 79 and round(day / 1e6) == 216

still(
    "One query: the clicks on each product on Thursday 12 November. How the files lie decides how much is read.",
    column(
        bars(
            ("JSON files, no folders", JSON / 1e9, "1.6 TB", "file", "bad"),
            ("Parquet, no folders", columns / 1e9, "79 GB", "table"),
            ("Parquet, a folder a day", day / 1e9, "216 MB", "table", "done"),
        ),
    ),
)
