"""The whole design: records as they came, links that can change, profiles made from both, and consents apart."""

from visuals import at, column, scene, still

s = scene(wide=(690, 310), narrow=(340, 476))
s.part("systems", "database", at(52, 60), at(52, 46), name="4 systems")
s.part("load", "server", at(186, 60), at(180, 46), name="Loader", note="stop list")
s.part("people", "block", at(356, 60, size=(180, 66)), at(230, 184, size=(180, 56)), name="source_people")
s.part("match", "server", at(544, 60), at(52, 184), name="Matching")
s.part("person", "person", at(650, 60), at(52, 296), name="Doubts")
s.part("links", "block", at(544, 184, size=(180, 66)), at(230, 280, size=(180, 56)), name="links")
s.part("customers", "block", at(320, 184, size=(180, 66)), at(230, 366, size=(180, 56)), name="customers")
s.part("consents", "block", at(320, 270, size=(180, 60)), at(230, 442, size=(180, 56)), name="consents")
s.part("teams", "browser", at(90, 184), at(52, 386), name="Teams", note="and mailings")
s.wire("take", "systems", "load")
s.wire("add", "load", "people", points=[(220, 60), (258, 60)], narrow={"points": [(180, 124), (180, 148)]})
s.wire("read", "people", "match", points=[(454, 60), (510, 60)], narrow={"points": [(132, 178), (86, 178)]})
s.wire("ask", "match", "person", points=[(578, 60), (625, 60)], narrow={"points": [(52, 240), (52, 258)]})
s.wire("link", "match", "links", points=[(544, 116), (544, 143)], narrow={"points": [(86, 194), (112, 194), (112, 280), (132, 280)]})
s.wire("decide", "person", "links", points=[(650, 116), (650, 130), (610, 130), (610, 143)], narrow={"points": [(80, 300), (132, 300)]})
s.wire("build", "links", "customers", points=[(446, 184), (418, 184)], narrow={"points": [(230, 312), (230, 334)]})
s.wire("show", "customers", "teams", points=[(222, 174), (132, 174)], narrow={"points": [(132, 374), (94, 374)]})
s.wire("may", "consents", "teams", points=[(222, 270), (180, 270), (180, 196), (132, 196)], narrow={"points": [(132, 442), (112, 442), (112, 396), (94, 396)]})
still(
    "The records stay as they came. Profiles are made from them each night, by the links of that night.",
    column(s.draw(now=["take", "add", "read", "link", "build", "show"], filled={"links": 1}, values={"people": "as they came", "links": "whose it is", "customers": "one row each", "consents": "asked each time"})),
)
