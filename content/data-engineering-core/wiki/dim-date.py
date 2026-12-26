"""Four rows of the date dimension, with what no function of a database can work out."""

from datetime import date

from visuals import column, records, still

STARTS = 2  # Quillby's fiscal year begins in February
HOLIDAYS = {date(2026, 12, 25): "Christmas"}


def row(day):
    quarter = (day.month - STARTS) % 12 // 3 + 1
    return [f"{day.day} {day:%b}", f"{day:%a}", HOLIDAYS.get(day, "none"), f"Q{quarter}"]


rows = [row(day) for day in (date(2026, 12, 24), date(2026, 12, 25), date(2027, 1, 31), date(2027, 2, 1))]
assert rows == [["24 Dec", "Thu", "none", "Q4"], ["25 Dec", "Fri", "Christmas", "Q4"], ["31 Jan", "Sun", "none", "Q4"], ["1 Feb", "Mon", "none", "Q1"]]
still(
    "Four days of the `date` table. Quillby's fiscal year begins in February, so January is still in Q4.",
    column(records(["date", "weekday", "holiday", "fiscal"], rows, now=[1, 3])),
)
