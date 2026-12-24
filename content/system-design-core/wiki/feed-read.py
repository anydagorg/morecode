"""Noor opens the app: one stored feed, then the posts it names."""

from visuals import at, go, scene, step

FEED = list(range(119, 99, -1))
assert len(FEED) == 20 and FEED[:3] == [119, 118, 117] and 104 in FEED

s = scene(wide=(680, 270), narrow=(340, 410))
s.part("noor", "phone", at(60, 128, badge=(0, -50)), at(170, 42, badge=(74, 0)), name="Noor")
s.part("api", "server", at(280, 128, badge=(0, -54)), at(170, 186, badge=(92, 0)), name="Feed server")
s.part("feed", "table", at(490, 56, value=(110, 0)), at(76, 324, value=(0, 72)), name="Noor's feed")
s.part("posts", "cache", at(490, 190, value=(110, 0)), at(264, 324, value=(0, 72)), name="Posts")
s.wire("ask", "noor", "api")
s.wire("which", "api", "feed", shift=-10, bend=390, narrow={"shift": -14, "bend": 262})
s.wire("what", "api", "posts", shift=10, bend=390, narrow={"shift": 14, "bend": 262})
held = {"feed": "119, 118, 117…"}

step(
    "Noor opens the app, and it asks for the first page.",
    s.draw(now="ask", values=held, moves=[go("ask", tag="GET /v1/feed")]),
)
step(
    "The server reads Noor's stored feed: **20 post numbers**, already in order.",
    s.draw(now="which", back="which", values={"feed": ("119, 118, 117…", "now")}, moves=[go("which", tag="first 20?", round=True, ms=2000)]),
)
step(
    "It gets the 20 posts behind those numbers from a cache, **all at once**.",
    s.draw(now="what", back="what", filled={"posts": 3}, values=held | {"posts": ("20 posts", "now")}, moves=[go("what", tag="20 numbers", round=True, ms=2000)]),
)
step(
    "Marco has deleted post 104. Its number finds nothing, so the page **skips it**.",
    s.draw(filled={"posts": 3}, values=held | {"posts": ("104 is gone", "bad")}, badges={"api": ("19 posts", "now")}),
)
step(
    "Noor gets the page. **Two quick reads**, as the work was done before.",
    s.draw(now="ask", back="ask", filled={"posts": 3}, values=held | {"posts": "19 found"}, badges={"noor": ("page 1", "done")}, moves=[go("-ask", tag="19 posts")]),
)
