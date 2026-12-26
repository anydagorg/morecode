"""What people want to know about an order, and what to leave out."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("Where is it now?", "phone", "for the help desk"),
    ("What was it on Monday?", "clock", "at any time that day"),
    ("How long to ship?", "table", "each order, each step"),
    ("What was cancelled?", "file", "and what was deleted"),
]
LEAVE = [("What each order holds", "file"), ("Is a pen in stock now?", "database"), ("Clicks before an order", "browser")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "Four questions about one table, `orders`. The other three need other tables, or the shop's own database.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)
