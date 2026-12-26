"""What a ride hailing service has to do, and what to leave out."""

from visuals import ICONS, at, column, scene, still

DO = [
    ("See a price", "browser", "before asking"),
    ("Ask for a ride", "phone", "one tap"),
    ("Get a near driver", "person", "within a minute"),
    ("Say yes or no", "clock", "10 s, for drivers"),
]
LEAVE = [("Ratings", "table"), ("Booking ahead", "clock"), ("Shared rides", "person"), ("Paying drivers", "key")]


def rows(items, width, apart, scale=0.72):
    """The items under each other, with their words in line. A badge goes at the end of a row."""
    s = scene(wide=(width, 296))
    top = (296 - apart * (len(items) - 1)) / 2
    for i, (name, icon, *more) in enumerate(items):
        x = 60 - ICONS[icon][0] * scale
        s.part(f"r{i}", icon, at(x, top + i * apart, scale, beside=True, badge=(262 - x, 0)), name=name, note=more[0] if more else None)
    return s


still(
    "All four belong in the design. The last two are where the time should go.",
    column(rows(DO, 312, 72).draw(badges={"r2": "hard part", "r3": "hard part"}), title="People should be able to…"),
    column(rows(LEAVE, 260, 72).draw(), title="Say these are out"),
)
