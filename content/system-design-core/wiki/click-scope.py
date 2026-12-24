"""What an ad click counter has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Open an ad", "phone", "and reach the shop"),
    ("Chart the clicks", "browser", "minute, hour or day"),
    ("Bill for the clicks", "file", "each counted once"),
    ("Split by country", "table", "or by device"),
]
LEAVE = [("Choosing the ad", "person"), ("Finding bots", "shield"), ("Sales after the click", "key")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(280 - x, 0)), name=name, note=more[0] if more else None)
    return s


MUST = {row: ("must", "done") for row in ("r0", "r1", "r2")}

still(
    "The first two are the product. The third decides how careful you have to be.",
    column(rows(DO, 318, 72).draw(badges=MUST), title="The system should…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)
