"""What three teams ask about a customer, and what to leave out."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("What did she buy?", "table", "on the web and in shops"),
    ("Is a ticket open?", "phone", "before we write to her"),
    ("May we write to her?", "shield", "for this purpose, today"),
    ("How many customers?", "person", "each one counted once"),
]
LEAVE = [("Who will buy next?", "clock"), ("What to show her now?", "browser"), ("What do others know?", "cdn")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "A guess about tomorrow is a model's work, a page needs an answer at once, and bought data is another decision.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 300, 84).draw(), title="Say these are out"),
)
