"""What a dating app has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Say who to meet", "person", "age, distance"),
    ("See a stack", "phone", "one person at a time"),
    ("Swipe yes or no", "browser", "on each card"),
    ("Hear about a match", "clock", "both people"),
]
LEAVE = [("Messages", "queue"), ("Photo uploads", "file"), ("Fake profiles", "shield"), ("Paid extras", "key")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 66 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(282 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "The last three are the product. The first one is a form, so say it and move on.",
    column(rows(DO, 320, 72).draw(badges={row: ("must", "done") for row in ("r1", "r2", "r3")}), title="People should be able to…"),
    column(rows(LEAVE, 260, 72).draw(), title="Say these are out"),
)
