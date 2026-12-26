"""Three calls: post a comment, open the stream, read older comments."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /v1/comments", "video and text", "201 Created", "comment 90"),
    ("GET /v1/streams/rye", "after=88", "200 OK", "89, 90, 91…"),
    ("GET /v1/comments", "before=71", "200 OK", "51 to 70"),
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
    "The answer to the stream call stays open, and new comments keep coming in it.",
    column(s.draw(now=["w0", "w1", "w2"], filled={"ask1": 1, "answer1": 1}, values=values)),
)
