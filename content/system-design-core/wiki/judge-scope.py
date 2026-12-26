"""What an online judge has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("Read a problem", "file", "and write code for it"),
    ("Submit the code", "browser", "in one of five languages"),
    ("Get a verdict", "shield", "right, wrong or too slow"),
    ("Take part in a contest", "clock", "with a board"),
]
LEAVE = [("Finding copied code", "table"), ("Writing problems", "key"), ("Comments", "person"), ("Paid plans", "server")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 290))
    top = (290 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 60 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(290 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "The verdict is the heart of it. The contest makes it hard.",
    column(
        rows(DO, 330, 70).draw(badges={"r0": ("must", "done"), "r1": ("must", "done"), "r2": ("must", "done"), "r3": "then"}),
        title="People should be able to…",
    ),
    column(rows(LEAVE, 290, 64).draw(), title="Say these are out"),
)
