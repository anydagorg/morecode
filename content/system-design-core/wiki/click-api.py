"""The two calls: a click that redirects, and the numbers of a chart."""

from visuals import at, column, scene, still

CALLS = [
    ("GET /go/81", "a click", "302 Found", "to the bike shop"),
    ("GET /v1/clicks", "a year, by day", "200 OK", "365 counts"),
]
s = scene(wide=(680, 176), narrow=(340, 184))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y = 42 + i * 92
    small = 42 + i * 98
    s.part(f"ask{i}", "block", at(180, y, size=(190, 64)), at(74, small, size=(136, 64)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 64)), at(264, small, size=(142, 64)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "The first call comes from a browser, the second from the advertiser's chart.",
    column(s.draw(now=["w0", "w1"], filled={"answer1": 1}, values=values)),
)
