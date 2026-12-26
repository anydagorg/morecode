"""The two calls: one says what can come to an address, the other orders it."""

from visuals import at, column, scene, still

CALLS = [
    ("GET /v1/products", "an address", "200 OK", "products, counts"),
    ("POST /v1/orders", "address, items", "201 Created", "by 20:10"),
]
s = scene(wide=(680, 176), narrow=(340, 184))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(78, small, size=(142, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(262, small, size=(142, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Both calls need the address: it decides which shops count.",
    column(s.draw(now=["w0", "w1"], filled={"ask1": 1, "answer1": 1}, values=values)),
)
