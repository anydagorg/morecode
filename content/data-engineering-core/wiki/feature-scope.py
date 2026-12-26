"""What a feature store has to answer, and what it leaves to others."""

from visuals import ICONS, at, column, scene, still

ASK = [
    ("What did we know then?", "table", "for each old basket"),
    ("What do we know now?", "phone", "in 5 milliseconds"),
    ("What has she just done?", "clock", "in the last 10 minutes"),
    ("What is there already?", "file", "each feature explained"),
]
LEAVE = [("Which model is best?", "server"), ("Is free delivery fair?", "person"), ("How much did we earn?", "database")]


def rows(items, width, apart, scale=0.68):
    """The items under each other, with their words in line."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        s.part(f"r{i}", icon, at(66 - ICONS[icon][0] * scale, top + i * apart, scale, beside=True), name=name, note=more[0] if more else None)
    return s


still(
    "The store keeps the numbers that models read. Making a model, and using it well, are other people's work.",
    column(rows(ASK, 340, 72).draw(), title="It should answer…"),
    column(rows(LEAVE, 300, 84).draw(), title="Say these are out"),
)
