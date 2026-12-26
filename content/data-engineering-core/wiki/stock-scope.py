"""What Quillby wants to know about its stock, and what to leave to others."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("How much is where, now?", "clock", "up to an hour old"),
    ("And on any past evening?", "table", "1,000 of them"),
    ("Why did it change?", "file", "sold, moved, lost"),
    ("Stock beside sales?", "browser", "same products, same days"),
]
LEAVE = [("Selling the last one", "person"), ("What to order next", "queue"), ("Which shelf it is on", "block")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        icon = "table" if icon == "block" else icon
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "Four questions, asked by people who plan. The shop's own system decides who gets the last pen.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 260, 84).draw(), title="Say these are out"),
)
