"""What a post search has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Find posts by words", "table", "all of the words"),
    ("Sort by newest", "clock", "or by most liked"),
    ("Follow the likes", "person", "as they change"),
    ("Find a phrase", "file", "words side by side"),
]
LEAVE = [("Private posts", "shield"), ("Results made for you", "person"), ("Photos and videos", "browser")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(284 - x, 0)), name=name, note=more[0] if more else None)
    return s


MUST = {row: ("must", "done") for row in ("r0", "r1", "r2")}

still(
    "All posts here are public, so everybody gets the same answer to a search.",
    column(rows(DO, 322, 72).draw(badges=MUST), title="The system should…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)
