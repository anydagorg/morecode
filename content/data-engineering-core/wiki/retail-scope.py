"""What the chain wants to know, and what to leave out."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("What sold, where, when?", "table", "down to one product"),
    ("What did an offer sell?", "key", "Ink week, 3 for 2"),
    ("On offer, and not sold?", "file", None),
    ("Shops and web together?", "browser", "ink, on both"),
]
LEAVE = [("Who bought it", "person"), ("Live numbers", "clock"), ("What to order next", "queue")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "Four questions about yesterday and the 1,000 days before. The other three need other data or another design.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 260, 84).draw(), title="Say these are out"),
)
