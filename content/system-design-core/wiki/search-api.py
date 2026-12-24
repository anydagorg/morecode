"""One call for people, and two streams of events from the rest of the network."""

from visuals import at, column, scene, still

CALLS = [
    ("GET /v1/search", "meteor, by likes", "200 OK", "20 posts"),
    ("post.created", "Elin's post 358", "Index", "4 lists get it"),
    ("post.liked", "post 358", "Like counter", "1 number changes"),
]
s = scene(wide=(680, 256), narrow=(340, 270))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y, small = 42 + i * 86, 42 + i * 93
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(74, small, size=(140, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(266, small, size=(142, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "People make the first call. The other two are events the network already has.",
    column(s.draw(now="w0", filled={"answer0": 1}, values=values)),
)
