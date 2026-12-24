"""A machine stops in the middle of a page, and another one goes on with its sites."""

from visuals import at, go, scene, step

LEASE, PAUSE = 30, 5
assert LEASE > PAUSE

s = scene(wide=(680, 316), narrow=(340, 440))
s.part("m1", "server", at(80, 58, badge=(84, -26)), at(62, 88, badge=(0, -50)), name="Machine 1")
s.part("m7", "server", at(80, 238, badge=(0, -48)), at(278, 88, badge=(0, -50)), name="Machine 7")
s.part("lease", "key", at(320, 142, value=(96, 0)), at(170, 196, value=(0, 74)), name="Lease on the site")
s.part("links", "database", at(580, 142, value=(0, 74)), at(170, 332, value=(0, 74)), name="Links")
s.wire("hold1", "m1", "lease", points=[(114, 72), (320, 72), (320, 118)], narrow={"points": [(76, 150), (76, 196), (130, 196)]})
s.wire("hold7", "m7", "lease", points=[(114, 230), (320, 230), (320, 204)], narrow={"points": [(264, 150), (264, 196), (210, 196)]})
s.wire("row1", "m1", "links", points=[(114, 46), (580, 46), (580, 102)], narrow={"points": [(48, 150), (48, 332), (136, 332)]})
s.wire("row7", "m7", "links", points=[(114, 254), (480, 254), (480, 142), (546, 142)], narrow={"points": [(292, 150), (292, 332), (204, 332)]})

step(
    "Machine 1 has the **lease** on the garden site: for now, only it may fetch there.",
    s.draw(now="hold1", hidden=["hold7", "row1", "row7"], values={"lease": "Machine 1", "links": "/roses: waiting"}, moves=[go("hold1", tag="renew")]),
)
step(
    "It takes `/roses` and writes that it has started.",
    s.draw(now="row1", hidden=["hold7", "row7"], values={"lease": "Machine 1", "links": ("/roses: started", "now")}, moves=[go("row1", tag="started", ms=1500)]),
)
step(
    "It crashes before the page is stored. The row still says **started**.",
    s.draw(bad="m1", hidden=["hold1", "hold7", "row1", "row7"], values={"lease": "Machine 1", "links": "/roses: started"}, badges={"m1": ("crashed", "bad")}),
)
step(
    "Nobody renews the lease, so it ends after 30 seconds. Machine 7 takes it.",
    s.draw(now="hold7", bad="m1", hidden=["hold1", "row1", "row7"], values={"lease": ("Machine 7", "now"), "links": "/roses: started"}, badges={"m1": ("crashed", "bad")}, moves=[go("hold7", tag="take over")]),
)
step(
    "It finds a page that was started and never done, so it **fetches it again**.",
    s.draw(now="row7", back="row7", bad="m1", hidden=["hold1", "row1"], values={"lease": "Machine 7", "links": "/roses: started"}, badges={"m1": ("crashed", "bad"), "m7": "/roses again"}, moves=[go("-row7", tag="/roses", ms=1500)]),
)
step(
    "The page is stored, and only then **done**. A second fetch does no harm.",
    s.draw(now="row7", bad="m1", hidden=["hold1", "row1"], values={"lease": "Machine 7", "links": ("/roses: done", "done")}, badges={"m1": ("crashed", "bad"), "m7": ("stored", "done")}, moves=[go("row7", tag="done", ms=1500)]),
)
