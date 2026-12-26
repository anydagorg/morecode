"""The orders say how many clicks are missing: a new version of the app loses half of them."""

from datetime import date

from visuals import column, records, still

assert date(2026, 12, 3).weekday() == 3
ORDERS = {"web": 25_800, "app": 17_200}
SEEN = {"web": 24_768, "app": 8_600}
USUAL = {"web": 96, "app": 99}
assert sum(ORDERS.values()) == 43_000
share = {k: round(100 * SEEN[k] / n) for k, n in ORDERS.items()}
assert share == {"web": 96, "app": 50}
usual = sum(ORDERS[k] * USUAL[k] for k in ORDERS) / sum(ORDERS.values())
assert round(usual) == 97

still(
    "Thursday 3 December, with assumed numbers. A new version of the app reports only half of its orders.",
    column(
        records(
            ["from", "orders", "seen", "share", "usual"],
            [[k, f"{ORDERS[k]:,}", f"{SEEN[k]:,}", f"{share[k]}%", f"{USUAL[k]}%"] for k in ORDERS],
            done=0, now=1,
        ),
    ),
)
