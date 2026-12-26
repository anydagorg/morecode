"""The review of the bad deploy: what happened, why nobody saw it, and one change with an owner."""

from datetime import date

from visuals import column, records, still

DEPLOY, FOUND, BY = date(2027, 3, 8), date(2027, 3, 15), date(2027, 3, 29)
assert (FOUND - DEPLOY).days == 7 and BY > FOUND

THEN = [["deployed", f"{DEPLOY.day} March"], ["found", f"{FOUND.day} March"], ["found by", "a reader"], ["harm", "a week wrong"]]
NEXT = [["missed", "no check saw it"], ["new check", "sum vs shop"], ["owner", "data team"], ["by", f"{BY.day} March"]]

still(
    "The review of the bad deploy: what happened, why it was missed, and one change with an owner and a date.",
    column(records(["what", "answer"], THEN), title="What happened"),
    column(records(["next", "answer"], NEXT, now=1), title="What changes"),
)
