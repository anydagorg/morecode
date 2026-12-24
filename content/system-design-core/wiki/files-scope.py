"""What a file storage service has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Upload a file", "file", "up to 20 GB"),
    ("Download it", "phone", "on any device"),
    ("Share it", "person", "with chosen people"),
    ("Sync devices", "browser", "without asking"),
]
LEAVE = [("Edit together", "table"), ("Old versions", "clock"), ("Virus checks", "shield")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 72 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(272 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "Four features make the product. The other three can wait.",
    column(rows(DO, 312, 72).draw(badges={f"r{i}": ("must", "done") for i in range(4)}), title="Users should be able to…"),
    column(rows(LEAVE, 290, 84).draw(), title="Say these are out"),
)
