"""What a chat service has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Write to one person", "phone", "text only"),
    ("Get missed messages", "clock", "after hours offline"),
    ("Small groups", "person", "up to 200 people"),
    ("Several devices", "browser", "with the same chats"),
]
LEAVE = [("Voice and video calls", "phone"), ("Channels for thousands", "queue"), ("Who is online now", "person")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(278 - x, 0)), name=name, note=more[0] if more else None)
    return s


MUST = {row: ("must", "done") for row in ("r0", "r1")}

still(
    "The first two are the product. Offer the other two, and leave the rest out.",
    column(rows(DO, 316, 72).draw(badges=MUST), title="Users should be able to…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)
