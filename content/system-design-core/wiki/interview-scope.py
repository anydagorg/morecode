"""Everything Twitter could do, and the three features to design."""

from visuals import ICONS, at, column, scene, still

WISHES = [
    ("Post tweets", "file", 0.5),
    ("Notifications", "clock", 0.45),
    ("Follow users", "person", 0.46),
    ("Direct messages", "queue", 0.45),
    ("See their tweets", "phone", 0.45),
    ("Search", "browser", 0.42),
    ("Trending topics", "table", 0.42),
]
KEEP = ["Post tweets", "Follow users", "See their tweets"]
icons = {name: icon for name, icon, _ in WISHES}

wishes = scene(wide=(280, 296))
for i, (name, icon, scale) in enumerate(WISHES):
    wishes.part(f"w{i}", icon, at(46 - ICONS[icon][0] * scale, 26 + i * 40.5, scale, beside=True, badge=(190 + ICONS[icon][0] * scale, 0)), name=name)
kept = [f"w{i}" for i, (name, _, _) in enumerate(WISHES) if name in KEEP]
assert len(kept) == 3

features = scene(wide=(260, 296))
for i, name in enumerate(KEEP):
    features.part(f"k{i}", icons[name], at(76, 50 + i * 98, 0.9, beside=True), name=name, number=i + 1)

still(
    "Three or four features are enough: interviewers grade your ability to focus.",
    column(
        wishes.draw(now=kept, badges={id: ("keep", "done") for id in kept}),
        title="The wish list",
        note="Everything Twitter could do. Too much for 45 minutes.",
    ),
    column(
        features.draw(),
        title="Users should be able to…",
        note="Say aloud that the others, such as notifications, are out of scope.",
    ),
)
