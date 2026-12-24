"""The three calls: a price, a ride, and a driver's answer."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /v1/quotes", "from, to", "201 Created", "7.40 until 22:44"),
    ("POST /v1/rides", "the quote", "202 Accepted", "searching"),
    ("PUT /v1/offers/2", "Viktor's yes", "200 OK", "Clara's street"),
]
s = scene(wide=(680, 268), narrow=(340, 282))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(78, small, size=(142, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(262, small, size=(142, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Clara makes the first two calls. The third is a driver's answer to an offer.",
    column(s.draw(now=["w0", "w1", "w2"], filled={"answer0": 1, "ask1": 1}, values=values)),
)
