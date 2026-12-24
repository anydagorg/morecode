"""What the crawler has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Follow links", "queue", "from a list of sites"),
    ("Keep the text", "file", "once for each page"),
    ("Obey site rules", "shield", "and don't rush"),
    ("Come back for changes", "clock", "a later crawl"),
]
LEAVE = [("Pages behind a login", "key"), ("Pages built by scripts", "browser"), ("Images and videos", "table"), ("Search", "database")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(282 - x, 0)), name=name, note=more[0] if more else None)
    return s


MUST = {row: ("must", "done") for row in ("r0", "r1", "r2")}

still(
    "The first three are the crawler. Offer the fourth, and leave the rest out.",
    column(rows(DO, 316, 72).draw(badges=MUST), title="The crawler should…"),
    column(rows(LEAVE, 290, 72).draw(), title="Say these are out"),
)
