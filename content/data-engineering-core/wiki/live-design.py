"""The whole design: one topic, a stream for today, the nightly run for the days before."""

from visuals import at, column, scene, still

s = scene(wide=(690, 300), narrow=(340, 480))
s.part("shop", "database", at(52, 54), at(52, 44), name="Shop", note="its log")
s.part("topic", "queue", at(196, 54), at(172, 44), name="Topic", note="7 days")
s.part("job", "server", at(340, 54), at(288, 44), name="Stream job")
s.part("live", "block", at(530, 54, size=(220, 66)), at(230, 176, size=(190, 62)), name="live_minutes")
s.part("night", "server", at(196, 216), at(52, 186), name="Warehouse", note="nightly run")
s.part("books", "block", at(344, 216, size=(180, 66)), at(230, 296, size=(190, 62)), name="daily_revenue")
s.part("api", "server", at(530, 172), at(230, 398), name="API")
s.part("screen", "browser", at(646, 172), at(60, 398), name="Screens")
s.wire("follow", "shop", "topic")
s.wire("take", "topic", "job")
s.wire("write", "job", "live", points=[(374, 54), (418, 54)], narrow={"points": [(288, 100), (288, 143)]})
s.wire("load", "topic", "night", narrow={"points": [(172, 120), (172, 130), (52, 130), (52, 150)]})
s.wire("build", "night", "books", points=[(230, 216), (252, 216)], narrow={"points": [(52, 262), (52, 296), (133, 296)]})
s.wire("today", "live", "api", points=[(530, 88), (530, 136)], narrow={"points": [(327, 176), (334, 176), (334, 398), (266, 398)]})
s.wire("past", "books", "api", points=[(436, 216), (464, 216), (464, 172), (494, 172)], narrow={"points": [(230, 328), (230, 362)]})
s.wire("show", "api", "screen", points=[(566, 172), (604, 172)], narrow={"points": [(194, 398), (102, 398)]})
still(
    "Today comes from the stream and earlier days from the books. The API knows where one ends and the other begins.",
    column(s.draw(now=["follow", "take", "write", "today", "show"], filled={"live": 1, "books": 1}, values={"live": "today", "books": "until yesterday"})),
)
