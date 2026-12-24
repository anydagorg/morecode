"""Owl Cam has 8 million followers: its post is stored once, and added when a feed is read."""

from visuals import at, go, scene, step

DAY = 86_400
FOLLOWERS, COPIES = 8_000_000, 6_000_000 * 200 / DAY
assert 9 < FOLLOWERS / COPIES / 60 < 10  # minutes of everybody else's copies
STORED, HUGE = [119, 118, 117], [120, 115]
page = sorted(STORED + HUGE, reverse=True)[:3]
assert page == [120, 119, 118]
lists = 1 + 3
assert lists == 4

s = scene(wide=(690, 290), narrow=(340, 462))
s.part("owl", "browser", (60, 64), (76, 40), name="Owl Cam")
s.part("write", "server", (230, 64), (76, 170), name="Post server")
s.part("huge", "table", at(510, 64, value=(94, 0)), at(76, 346, value=(0, 88)), name="Owl Cam's posts", note="one list")
s.part("noor", "phone", at(60, 216, badge=(0, -48)), at(264, 40, badge=(-62, 0)), name="Noor")
s.part("read", "server", at(230, 216, badge=(0, -52)), at(264, 170, badge=(-75, -32)), name="Feed server")
s.part("feeds", "table", at(510, 216, value=(110, 0)), at(264, 346, value=(0, 88)), name="Noor's feed", note="and 8M others")
s.wire("post", "owl", "write", narrow={})
s.wire("save", "write", "huge", narrow={})
s.wire("copy", "write", "feeds", points=[(264, 80), (420, 80), (420, 204), (470, 204)], narrow={"points": [(110, 170), (170, 170), (170, 338), (224, 338)]})
s.wire("open", "noor", "read", narrow={})
s.wire("stored", "read", "feeds", narrow={})
s.wire("extra", "read", "huge", points=[(264, 200), (350, 200), (350, 80), (470, 80)], narrow={"points": [(230, 170), (170, 170), (170, 338), (116, 338)]})
old = {"feeds": "119, 118, 117…"}

step(
    "Owl Cam has 8 million followers. One post would mean **8 million copies**.",
    s.draw(now="post", bad="copy", hidden=["extra", "save"], values=old | {"huge": "115…", "feeds": ("8M copies", "bad")}, moves=[go("post", tag="owlet")]),
)
step(
    "So nothing is copied. Post 120 goes into **one list**, Owl Cam's own.",
    s.draw(now="save", hidden=["copy", "extra"], values=old | {"huge": ("120, 115…", "now")}, moves=[go("save", tag="120")]),
)
held = old | {"huge": "120, 115…"}
step(
    "Noor opens the app. The server reads Noor's **stored feed**, as before.",
    s.draw(now=["open", "stored"], hidden=["copy", "extra"], values=held | {"feeds": (old["feeds"], "now")}, moves=[go("open", "stored", tag="first 20?", ms=2200)]),
)
step(
    "It also reads the lists of the **3 huge accounts** Noor follows.",
    s.draw(now="extra", back="extra", hidden="copy", values=held | {"huge": ("120, 115…", "now")}, moves=[go("extra", tag="newest?", round=True, ms=2200)]),
)
step(
    "It merges them by number. **4 lists read, in place of 8 million copies.**",
    s.draw(now="open", back="open", hidden="copy", values=held, badges={"read": ("merged", "done")}, moves=[go("-open", tag="120, 119, 118")]),
)
