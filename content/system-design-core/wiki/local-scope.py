"""What a local delivery service has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("See what can come", "phone", "within the hour"),
    ("Order several items", "file", "all of them, or none"),
]
LEAVE = [("Payment", "key"), ("Riders and routes", "person"), ("Search", "browser"), ("Returns", "file")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 270))
    top = (270 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 60 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(272 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "Two features are enough for 45 minutes. Name the rest and leave it out.",
    column(rows(DO, 312, 100).draw(badges={row: ("must", "done") for row in ("r0", "r1")}), title="Customers should be able to…"),
    column(rows(LEAVE, 260, 62).draw(), title="Say these are out"),
)
