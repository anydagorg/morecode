"""Three calls: see the hall, hold seats, pay for them."""

from visuals import at, column, scene, still

CALLS = [
    ("GET /shows/88/seats", "which show", "200 OK", "every seat"),
    ("POST /holds", "B14", "201 Created", "until 10:24"),
    ("POST /holds/h7/pay", "payment p5", "200 OK", "sold"),
]
s = scene(wide=(680, 268), narrow=(340, 282))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(196, 64)), at(90, small, size=(172, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(276, small, size=(120, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Buying takes two calls, because minutes pass between them.",
    column(s.draw(now=["w1", "w2"], filled={"answer1": 1, "answer2": 1}, values=values)),
)
