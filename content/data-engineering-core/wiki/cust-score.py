"""Three club cards beside Vera's account, with points for what is equal."""

from visuals import column, records, still

POINTS = {"name": {"same": 4, "“V.”": 1}, "phone": {"same": 4, "no": 0}, "street": {"same": 3, "no": -2}}
CARDS = {"640": ("same", "same", "same"), "880": ("“V.”", "same", "same"), "655": ("same", "no", "no")}
SURE, ASK = 10, 6
totals = {card: sum(POINTS[f][v] for f, v in zip(POINTS, values)) for card, values in CARDS.items()}
assert totals == {"640": 11, "880": 8, "655": 2}


def verdict(n):
    return "join" if n >= SURE else "look" if n >= ASK else "apart"


assert [verdict(n) for n in totals.values()] == ["join", "look", "apart"]


def signed(n):
    return f"{n:+d}".replace("-", "−") if n else "0"


rows = [[field] + [f"{CARDS[c][i]} {signed(POINTS[field][CARDS[c][i]])}" for c in CARDS] for i, field in enumerate(POINTS)]
rows.append(["points", *totals.values()])
rows.append(["so", *(verdict(n) for n in totals.values())])

still(
    "Three club cards beside Vera's account. From 10 points on they are joined, and from 6 on someone looks.",
    column(records(["field", "640", "880", "655"], rows, now=4), title="Cards 640, 880 and 655"),
)
