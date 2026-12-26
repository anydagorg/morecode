"""What the bank wants to know, and what to leave out."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("What was in it that day?", "clock", "any account, any day"),
    ("What do we hold in all?", "table", "to the cent"),
    ("What does Ida hold?", "person", "joint accounts too"),
    ("What did we say then?", "file", "and what changed since"),
]
LEAVE = [("May this card pay now?", "shield"), ("Is this payment a fraud?", "person"), ("Other currencies", "file")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "Four questions about past evenings. The other three need the bank's own systems at that very moment, or more data.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 300, 84).draw(), title="Say these are out"),
)
