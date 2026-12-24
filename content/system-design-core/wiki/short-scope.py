"""What a URL shortener has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Shorten a long link", "browser", None),
    ("Open a short link", "phone", None),
    ("Choose the ending", "key", "/night-opening"),
    ("Set an end date", "clock", "31 January, 18:00"),
]
LEAVE = [("Accounts", "person"), ("Click statistics", "table"), ("Spam checks", "shield")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(272 - x, 0)), name=name, note=more[0] if more else None)
    return s


MUST = {row: ("must", "done") for row in ("r0", "r1")}


still(
    "The first two are the product. Offer the other two, and leave the rest out.",
    column(rows(DO, 312, 72).draw(badges=MUST), title="Users should be able to…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)
