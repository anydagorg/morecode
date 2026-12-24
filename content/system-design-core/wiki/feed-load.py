"""New posts against feed pages, a second, and the minute in which the owlet hatches."""

from visuals import bars, column, still

DAY = 86_400
people, opens, posts = 60_000_000, 10, 6_000_000
pages = people * opens
assert pages == 100 * posts
new, average = posts / DAY, pages / DAY
assert round(new, -1) == 70 and round(average, -3) == 7_000
hatched = 3_000_000 / 60
assert hatched == 50_000

still(
    "60M people open the app 10 times a day. The peak is the minute an owlet hatches.",
    column(
        bars(
            ("New posts", new, "70 a second", "file"),
            ("Feed pages", average, "7,000 a second", "phone"),
            ("At the peak", hatched, "50,000 a second", "phone", "now"),
        )
    ),
)
