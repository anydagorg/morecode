"""The two calls: one gives a code for a link, the other gives the link back."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /v1/links", "the long link", "201 Created", "15G4DT"),
    ("GET /15G4DT", "the code", "302 Found", "the long link"),
]
s = scene(wide=(680, 176), narrow=(340, 184))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(76, small, size=(134, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(264, small, size=(134, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "The first call turns a long link into a code. The second turns it back.",
    column(s.draw(now=["w0", "w1"], filled={"answer0": 1, "ask1": 1}, values=values)),
)
