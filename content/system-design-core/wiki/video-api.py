"""Two calls to our servers, and one to the CDN that they lead to."""

from visuals import at, column, scene, still

CALLS = [
    ("POST /v1/videos", "title and size", "201 Created", "upload links"),
    ("GET /v1/videos/v31", "which video", "200 OK", "the list's link"),
    ("GET …/list.m3u8", "from the CDN", "200 OK", "every segment"),
]
s = scene(wide=(680, 268), narrow=(340, 282))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(83, small, size=(160, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(267, small, size=(140, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "Two calls reach our servers. The list and the video come from the CDN.",
    column(s.draw(now=["w0", "w1", "w2"], filled={"answer2": 1}, values=values)),
)
