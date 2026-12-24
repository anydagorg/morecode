"""What a leaderboard has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("See the top 10", "table", "of 30 million"),
    ("See my place", "person", "right after a race"),
    ("See who is near me", "phone", "two above, two below"),
    ("Start again monthly", "clock", "at midnight, UTC"),
]
LEAVE = [("Boards for friends", "person"), ("Prizes", "key"), ("Finding cheaters", "shield")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 60 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(276 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "The place of one player is the hard one. Name the rest and leave it out.",
    column(rows(DO, 316, 72).draw(badges={"r0": ("must", "done"), "r1": ("must", "done")}), title="Players should be able to…"),
    column(rows(LEAVE, 260, 84).draw(), title="Say these are out"),
)
