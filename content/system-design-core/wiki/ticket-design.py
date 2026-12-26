"""The whole ticket service, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 410), narrow=(340, 476))
s.part("app", "phone", (44, 156), at(136, 36, beside=True), name="App")
s.part("room", "shield", (190, 250), (264, 118), name="Waiting room", note="500 at a time")
s.part("shows", "server", (360, 50), (60, 118), name="Shows", note="search, pages")
s.part("book", "server", (360, 250), (264, 254), name="Booking", note="hold and pay")
s.part("copies", "database", (624, 50), (60, 396), name="Copies", note="a moment old")
s.part("map", "cache", (492, 158), (156, 254), name="Map", note="1 s old")
s.part("seats", "database", (624, 250), (174, 396), name="Seats", note="the truth")
s.part("pay", "block", at(492, 354, size=(150, 58)), at(286, 396, size=(92, 58)), name="Payment")
s.wire("find", "app", "shows", points=[(69, 146), (114, 146), (114, 50), (326, 50)], narrow={"points": [(111, 36), (60, 36), (60, 78)]})
s.wire("buy", "app", "room", points=[(69, 166), (114, 166), (114, 250), (158, 250)], narrow={"points": [(200, 36), (264, 36), (264, 79)]})
s.wire("in", "room", "book", narrow={})
s.wire("read", "shows", "copies", narrow={})
s.wire("look", "book", "map", points=[(360, 210), (360, 158), (454, 158)], narrow={})
s.wire("hold", "book", "seats", narrow={"points": [(240, 329), (240, 342), (184, 342), (184, 357)]})
s.wire("money", "book", "pay", points=[(360, 325), (360, 354), (409, 354)], narrow={"points": [(286, 329), (286, 359)]})
s.wire("follow", "seats", "copies", points=[(634, 211), (634, 129)], narrow={"points": [(140, 396), (94, 396)]})
s.wire("fresh", "seats", "map", points=[(606, 211), (606, 158), (530, 158)], narrow={"points": [(160, 357), (160, 329)]})
still(
    "Only a big sale goes through the waiting room. Anyone can search at any time.",
    column(s.draw(now=["buy", "in", "hold"], filled={"map": 3}, values={"pay": "outside"})),
)
