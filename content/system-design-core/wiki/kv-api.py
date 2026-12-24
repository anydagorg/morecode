"""The two calls. The version a read gives comes back with the next write."""

from visuals import at, column, scene, still

CALLS = [
    ("get", "playlist:trip", "12 songs", "version 7:4"),
    ("put, based on 7:4", "13 songs", "saved", "version 7:5"),
]
s = scene(wide=(680, 216), narrow=(340, 222))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 128
    small = 42 + i * 134
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(82, small, size=(156, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(270, small, size=(128, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
s.wire(
    "loop", "answer0", "ask1", points=[(500, 82), (500, 106), (180, 106), (180, 130)],
    narrow={"points": [(270, 82), (270, 109), (82, 109), (82, 136)]},
)
still(
    "A read gives a value and its version. The next write says which version it saw.",
    column(s.draw(now="loop", filled={"answer0": 1}, values=values)),
)
