"""What the people who run the day want to see, and what to leave out."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("Are orders coming in?", "clock", "this minute"),
    ("How is the hour going?", "table", "orders and revenue"),
    ("Is one country quiet?", "browser", "each of the ten"),
    ("What was yesterday?", "file", "as in the books"),
]
LEAVE = [("Which products sell?", "database"), ("Where do visitors leave?", "person"), ("Is a payment a fraud?", "shield")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "Products and visitors can wait until morning. A fraud has to be stopped before the order is taken.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 300, 84).draw(), title="Say these are out"),
)
