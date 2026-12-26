"""Which table each number on the screen comes from, before and after the nightly run."""

from visuals import records, step

EACH = 25
wed_books, later = 42_980 * EACH, 80
friday = wed_books - later * EACH
assert (wed_books, friday) == (1_074_500, 1_072_500)
TUE = "€1,075,000"


def table(hour, wednesday, source, tuesday=TUE, **marks):
    return records(["number", "from", "shown"], [["last hour", "live", hour], ["Wednesday", source, wednesday], ["Tuesday", "books", tuesday]], **marks)


step("Wednesday, 23:30. The day isn't over, so its number is **live**. Tuesday comes from the books.", table("so far", "so far", "live", now=1, done=2))
step("Thursday, 00:20. Wednesday is over and still **provisional**. The last hour lies on both sides of midnight.", table("so far", "provisional", "live", now=[0, 1], done=2))
step("Thursday, 02:30. The run is done and checked. Wednesday now comes **from the books**.", table("so far", f"€{wed_books:,}", "books", now=1, done=2))
step("Friday, 02:30. Since then 80 of its orders were cancelled. The books changed, and **so does the screen**.", table("so far", f"€{friday:,}", "books", done=[1, 2]))
