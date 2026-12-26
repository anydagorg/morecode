"""What the dashboard shows at one moment, and which of its numbers come from the books."""

from datetime import date

from visuals import at, column, scene, still

assert (date(2026, 12, 2).weekday(), date(2026, 12, 1).weekday()) == (2, 1)
MINUTE, EACH = 50, 25  # orders in a busy minute, euros of goods in an order
assert (60 * MINUTE, 60 * MINUTE * EACH) == (3_000, 75_000)
TUESDAY = 44_000 - 1_000  # placed, less those cancelled by the nightly run
assert TUESDAY * EACH == 1_075_000

s = scene(wide=(680, 186), narrow=(340, 300))
TILES = [("orders", "Orders, last hour", (116, 50), (88, 48)), ("money", "Revenue, last hour", (340, 50), (252, 48)), ("minute", "This minute", (564, 50), (88, 146)), ("before", "Tuesday", (228, 142), (252, 146)), ("age", "Up to date", (452, 142), (170, 244))]
for id, name, wide, narrow in TILES:
    s.part(id, "block", at(*wide, size=(206, 74)), at(*narrow, size=(156, 76)), name=name)
still(
    "Wednesday 2 December, 20:41:12, a busy hour. Tuesday is from the books, and the rest is counted as it happens.",
    column(s.draw(filled={"before": 1}, now=["orders", "money", "minute"], values={"orders": "3,000", "money": "€75,000", "minute": "8 so far", "before": "€1,075,000", "age": "4 s ago"})),
)
