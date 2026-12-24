"""The three calls: one brings a result, two read the board."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /results", "game server only", "The new total", "12,500"),
    ("GET /top", "any app", "10 players", "names, points"),
    ("GET /players/p4471", "any app", "One place", "3,600,000"),
]
s = scene(wide=(680, 264), narrow=(340, 276))
values = {}
for i, (ask, who, name, back) in enumerate(CALLS):
    y, small = 42 + i * 90, 42 + i * 96
    s.part(f"ask{i}", "block", at(170, y, size=(210, 64)), at(88, small, size=(160, 64)), name=ask)
    s.part(f"answer{i}", "block", at(510, y, size=(210, 64)), at(270, small, size=(124, 64)), name=name)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": who, f"answer{i}": back}
still(
    "The first call changes the board, so **only our game server** may make it.",
    column(s.draw(now=["w0", "ask0"], filled={"ask0": 1}, values=values)),
)
