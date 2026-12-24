"""The three calls: get people to look at, answer about one of them, and list the matches."""

from visuals import at, column, scene, still

CALLS = [
    ("GET /v1/stack", "who I am", "200 OK", "20 cards"),
    ("PUT /v1/swipes/71", "yes or no", "200 OK", "match: true"),
    ("GET /v1/matches", "who I am", "200 OK", "Jonas, Pablo"),
]
s = scene(wide=(680, 260), narrow=(340, 266))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 40 + i * 90
    small = 40 + i * 93
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(76, small, size=(144, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(264, small, size=(144, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Person 71 is Jonas. The server knows who asks from the login.",
    column(s.draw(now="w1", filled={"ask1": 1, "answer1": 1}, values=values)),
)
