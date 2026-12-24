"""One call hands the code in, and another asks for the verdict until it is there."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /submissions", "Mira's code", "202 Accepted", "s81, queued"),
    ("GET /submissions/s81", "a second later", "200 OK", "running"),
    ("GET /submissions/s81", "asked again", "200 OK", "accepted"),
]
s = scene(wide=(680, 268), narrow=(340, 282))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y, small = 42 + i * 92, 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(210, 64)), at(92, small, size=(176, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(272, small, size=(128, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "The first call is quick. The page asks again until the verdict is there.",
    column(s.draw(now="w2", filled={"answer2": 1}, values=values)),
)
