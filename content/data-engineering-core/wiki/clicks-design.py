"""The whole design: a log, every click kept, sessions cut each night, and the numbers people read."""

from visuals import at, column, scene, still

s = scene(wide=(690, 300), narrow=(340, 480))
s.part("app", "phone", at(52, 54), at(52, 44), name="Site and app")
s.part("log", "queue", at(200, 54), at(172, 44), name="Topic", note="7 days")
s.part("load", "server", at(344, 54), at(288, 44), name="Loader")
s.part("shop", "database", at(52, 216), at(52, 190), name="Shop", note="its orders")
s.part("check", "shield", at(200, 216), at(52, 320), name="Nightly check")
s.part("clicks", "block", at(566, 54, size=(200, 66)), at(230, 180, size=(180, 62)), name="clicks")
s.part("sessions", "block", at(566, 156, size=(200, 66)), at(230, 290, size=(180, 62)), name="sessions")
s.part("days", "block", at(566, 258, size=(200, 66)), at(230, 400, size=(180, 62)), name="funnel_days")
s.part("read", "browser", at(344, 238), at(52, 424), name="Reports")
s.wire("send", "app", "log")
s.wire("take", "log", "load")
s.wire("add", "load", "clicks", label="1 hour", points=[(378, 54), (464, 54)], narrow={"points": [(288, 100), (288, 147)], "label_at": (232, 130)})
s.wire("cut", "clicks", "sessions", points=[(566, 88), (566, 121)], narrow={"points": [(230, 212), (230, 257)]})
s.wire("count", "sessions", "days", points=[(566, 190), (566, 223)], narrow={"points": [(230, 322), (230, 367)]})
s.wire("show", "days", "read", points=[(464, 258), (386, 258)], narrow={"points": [(138, 412), (94, 412)]})
s.wire("orders", "shop", "check", points=[(88, 216), (166, 216)], narrow={"points": [(52, 262), (52, 286)]})
s.wire("same", "sessions", "check", points=[(464, 156), (200, 156), (200, 180)], narrow={"points": [(138, 300), (86, 300)]})
still(
    "Every click is kept, the robots' too. Sessions and daily numbers are made from them each night.",
    column(s.draw(now=["send", "take", "add", "cut", "count"], filled={"clicks": 1}, values={"clicks": "robots marked", "sessions": "day it began", "days": "counts, sketches"})),
)
