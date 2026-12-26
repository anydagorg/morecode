"""What live comments have to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Post a comment", "file", "a short text"),
    ("See new ones live", "phone", "within 2 seconds"),
    ("Scroll to older ones", "clock", "page by page"),
    ("Go on after a break", "server", "with what was missed"),
]
LEAVE = [("The video stream", "browser"), ("Likes and replies", "table"), ("Blocking bad words", "shield")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(290 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "Seeing new comments live is the hard one, and the break makes it harder.",
    column(rows(DO, 330, 72).draw(badges={f"r{i}": ("must", "done") for i in range(4)}), title="Viewers should be able to…"),
    column(rows(LEAVE, 280, 84).draw(), title="Say these are out"),
)
