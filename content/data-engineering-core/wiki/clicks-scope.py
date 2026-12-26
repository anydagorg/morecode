"""What the shop wants to know about its visitors, and what to leave out."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("Where do they leave?", "browser", "step by step"),
    ("How many visitors?", "person", "a day, a week, a year"),
    ("What led to an order?", "table", "each click of the visit"),
    ("Is the checkout better?", "clock", "this week or last"),
]
LEAVE = [("How much did we earn?", "database"), ("What to show Ella now?", "phone"), ("Where else does she buy?", "cdn")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "Revenue comes from the orders. An offer for Ella needs an answer in seconds, and other shops are not ours to watch.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 300, 84).draw(), title="Say these are out"),
)
