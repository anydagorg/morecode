"""What a ticket service has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Find a show", "browser", "by words or date"),
    ("See the free seats", "table", "on a map of the hall"),
    ("Buy the seats", "key", "yours while you pay"),
]
LEAVE = [("Resale", "person"), ("Changing prices", "file"), ("Adding shows", "server"), ("Entry at the door", "phone")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 270))
    top = (270 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 60 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(272 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "Three features are enough for 45 minutes. Name the rest and leave it out.",
    column(rows(DO, 312, 84).draw(badges={f"r{i}": ("must", "done") for i in range(3)}), title="Visitors should be able to…"),
    column(rows(LEAVE, 260, 62).draw(), title="Say these are out"),
)
