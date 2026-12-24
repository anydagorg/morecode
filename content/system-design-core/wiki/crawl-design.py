"""The whole crawler, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 366), narrow=(340, 480))
s.part("lease", "key", (72, 62), (72, 40), name="Leases", note="who has which site")
s.part("links", "database", (72, 214), (72, 170), name="Links", note="split by site")
s.part("sites", "browser", (262, 58), (264, 34), name="The sites", note="robots.txt first")
s.part("fetch", "server", (262, 214), (264, 170), name="Fetchers", note="15 machines")
s.part("todo", "queue", (456, 126), (72, 300), name="To read")
s.part("store", "file", (456, 254), (264, 300), name="Storage", note="pages and texts")
s.part("read", "server", (624, 186), (168, 398), name="Readers", note="many")
s.wire("own", "lease", "fetch", points=[(109, 62), (170, 62), (170, 204), (228, 204)], narrow={"points": [(109, 40), (166, 40), (166, 158), (230, 158)]})
s.wire("take", "links", "fetch", points=[(106, 224), (228, 224)], narrow={"points": [(106, 178), (230, 178)]})
s.wire("get", "fetch", "sites", narrow={})
s.wire("note", "fetch", "todo", points=[(296, 204), (360, 204), (360, 126), (412, 126)], narrow={"points": [(230, 196), (166, 196), (166, 300), (116, 300)]})
s.wire("save", "fetch", "store", points=[(296, 224), (360, 224), (360, 254), (428, 254)], narrow={})
s.wire("next", "todo", "read", points=[(500, 126), (556, 126), (556, 176), (590, 176)], narrow={"points": [(72, 358), (72, 390), (134, 390)]})
s.wire("open", "store", "read", points=[(484, 254), (556, 254), (556, 196), (590, 196)], narrow={"points": [(264, 375), (264, 400), (202, 400)]})
s.wire("back", "read", "links", points=[(624, 261), (624, 346), (72, 346), (72, 289)], narrow={"points": [(134, 416), (16, 416), (16, 170), (38, 170)]})
still(
    "Links go round the loop. Each site has one fetcher, which sets its pace.",
    column(s.draw(now=["take", "get", "save", "back"])),
)
