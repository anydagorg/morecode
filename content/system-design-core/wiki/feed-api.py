"""Three calls: publish a post, follow an account, read a page of the feed."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /v1/posts", "text and photo", "201 Created", "post 118"),
    ("PUT /v1/follows/lena", "no body", "204 No Content", "followed"),
    ("GET /v1/feed", "before=118", "200 OK", "20 older posts"),
]
s = scene(wide=(680, 268), narrow=(340, 282))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(85, small, size=(166, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(276, small, size=(122, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "The feed call names the last post the phone has, and gets the ones before it.",
    column(s.draw(now=["w0", "w1", "w2"], filled={"ask2": 1, "answer2": 1}, values=values)),
)
