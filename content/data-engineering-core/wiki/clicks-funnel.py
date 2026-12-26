"""The time of each step lies in the session's row, so a year's funnel reads few columns of few rows."""

from visuals import bars, column, records, still

YEAR = 8_640_000 * 365
json = YEAR * 500
parquet = json / 4 * 4 / 10  # 4 of 10 equal columns: visitor, time, action, robot or not
SESSIONS, COLUMNS = 1_008_000 * 365, 5  # the day and four steps, 8 bytes each
rows = SESSIONS * COLUMNS * 8
assert (round(json / 1e12, 1), round(parquet / 1e9), round(rows / 1e9)) == (1.6, 158, 15)

TIMES = [("A", "19:02", "19:05", "19:11", "19:13"), ("B", "20:10", None, None, None), ("C", "20:40", None, None, None), ("D", "21:00", "21:04", "21:09", None)]
reached = {name: sum(t is not None for t in times) for name, *times in TIMES}
assert reached == {"A": 4, "B": 1, "C": 1, "D": 3}

still(
    "Session C had filled a basket at 20:31, before it opened a product. That is the wrong order, so the step stays empty.",
    column(records(["id", "view", "basket", "checkout", "order"], [[name, *(t or "—" for t in times)] for name, *times in TIMES], now=2), title="Four rows of sessions"),
    column(
        bars(("All clicks, as JSON", json / 1e9, "1.6 TB", "file"), ("Clicks, 4 columns of Parquet", parquet / 1e9, "158 GB", "table"), ("Sessions, 5 columns", rows / 1e9, "15 GB", "table", "now")),
        title="Read for a year's funnel",
    ),
)
