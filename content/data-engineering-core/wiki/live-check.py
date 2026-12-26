"""No new orders: is the shop quiet, or has something stopped? A test change tells them apart."""

from visuals import column, records, still

LIMIT = 30  # seconds without a test change
CASES = [("busy hour", 2, 4), ("quiet night", 360, 4), ("job stopped", 360, 360)]


def said(seconds):
    return f"{seconds // 60} min" if seconds >= 60 else f"{seconds} s"


states = ["old" if beat > LIMIT else "live" for *_, beat in CASES]
assert states == ["live", "live", "old"]
still(
    "Six minutes without an order can be normal at night. Over 30 seconds without a test change is not.",
    column(
        records(["moment", "order", "test", "screen"], [[name, said(order), said(beat), state] for (name, order, beat), state in zip(CASES, states)], done=[0, 1], now=2, focus="test"),
        title="Age of the newest order and test change",
    ),
)
