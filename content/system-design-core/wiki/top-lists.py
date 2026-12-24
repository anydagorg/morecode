"""The top 3 of the last hour, a minute apart: a big minute leaves, and a video falls out."""

from visuals import column, records, still

# Thousands of views in the last hour. Only Penguin race changes: it wins 10 and loses 210.
BEFORE = {"Penguin race": 900, "Night train": 850, "Paper rocket": 820, "One-pan ramen": 810}
AFTER = BEFORE | {"Penguin race": 900 + 10 - 210}


def places(totals):
    return sorted(totals, key=totals.get, reverse=True)


assert places(BEFORE) == ["Penguin race", "Night train", "Paper rocket", "One-pan ramen"]
assert places(AFTER) == ["Night train", "Paper rocket", "One-pan ramen", "Penguin race"]
assert AFTER["Penguin race"] == 700


def table(totals, **marks):
    return records(["Place", "Video", "Views"], [[i, name, f"{totals[name]}k"] for i, name in enumerate(places(totals), 1)], **marks)


still(
    "A minute apart. Penguin race falls because its best minute is now too old.",
    column(table(BEFORE, now=0), title="The last hour at 15:05", note="Penguin race had one huge minute at 14:05."),
    column(table(AFTER, bad=3), title="The last hour at 15:06", note="That minute is no longer in the last hour."),
)
