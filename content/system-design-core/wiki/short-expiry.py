"""A link that ends at 18:00, and a cached copy that would outlive it."""

from visuals import at, go, scene, step

END, CLICK, LATER = 18 * 60, 16 * 60, 18 * 60 + 30


def clock(minutes):
    return f"{minutes // 60}:{minutes % 60:02}"


s = scene(wide=(680, 262), narrow=(340, 372))
s.part("clock", "none", at(60, 108, value=(0, 26)), at(50, 46, value=(0, 26)), name="Time")
s.part("api", "server", at(220, 122, badge=(0, -56)), at(170, 60, badge=(90, 0)), name="Server")
s.part("cache", "cache", at(480, 56, value=(96, 0)), at(76, 250, value=(0, 72)), name="Cache")
s.part("links", "database", at(480, 186, value=(96, 0)), at(264, 250, value=(0, 72)), name="Links")
s.wire("copy", "api", "cache", shift=-10, bend=340, narrow={"shift": -14, "bend": 164})
s.wire("row", "api", "links", shift=10, bend=340, narrow={"shift": 14, "bend": 164})
ends = {"links": f"ends {clock(END)}"}

step(
    "The night opening's link **ends at 18:00** today.",
    s.draw(values=ends | {"clock": clock(CLICK), "cache": "empty"}),
)
step(
    "A click at 16:00 copies it into the cache, to keep for **24 hours**.",
    s.draw(
        now=["row", "copy"], back="row", filled={"cache": 1}, values=ends | {"clock": clock(CLICK), "cache": "for 24 h"},
        moves=[go("-row", "copy", tag="15G4DT", ms=2400)],
    ),
)
assert LATER > END and CLICK + 24 * 60 > LATER
step(
    "At 18:30 the link is over, but the copy **still sends people there**.",
    s.draw(
        bad="copy", back="copy", filled={"cache": 1}, values=ends | {"clock": clock(LATER), "cache": ("for 24 h", "bad")},
        badges={"api": ("302 Found", "bad")}, moves=[go("-copy", tag="15G4DT")],
    ),
)
left = END - CLICK
assert left == 120
step(
    "The fix: at 16:00, keep the copy only for the **2 hours left**.",
    s.draw(
        now=["row", "copy"], back="row", filled={"cache": 1}, values=ends | {"clock": clock(CLICK), "cache": ("for 2 h", "now")},
        moves=[go("-row", "copy", tag="15G4DT", ms=2400)],
    ),
)
step(
    "At 18:00 the copy goes too: `410 Gone`. **A copy never outlives its link.**",
    s.draw(
        now="row", values=ends | {"clock": clock(LATER), "cache": "empty"}, badges={"api": ("410 Gone", "done")},
        moves=[go("row", tag="15G4DT?", round=True, ms=1600)],
    ),
)
