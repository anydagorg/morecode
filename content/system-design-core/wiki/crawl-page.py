"""One page: fetched, stored as it came, and read by another worker."""

from visuals import at, go, scene, step

s = scene(wide=(690, 346), narrow=(340, 480))
s.part("links", "database", at(64, 196, badge=(0, -48)), at(76, 176, badge=(0, -46)), name="Links")
s.part("fetch", "server", at(228, 196, badge=(84, -26)), at(264, 176), name="Fetcher")
s.part("site", "browser", at(228, 48), at(264, 38), name="fern-garden.example")
s.part("todo", "queue", at(430, 100, value=(0, -36)), at(76, 304, value=(0, -36)), name="To read")
s.part("store", "file", at(430, 238, badge=(0, -46)), at(264, 304, badge=(-10, -44)), name="Storage")
s.part("read", "server", at(616, 168, badge=(0, -52)), at(170, 412), name="Reader")
s.wire("take", "links", "fetch")
s.wire("get", "fetch", "site", narrow={})
s.wire("save", "fetch", "store", points=[(262, 206), (330, 206), (330, 238), (402, 238)], narrow={"points": [(298, 176), (324, 176), (324, 304), (292, 304)]})
s.wire("note", "fetch", "todo", points=[(262, 186), (330, 186), (330, 100), (386, 100)], narrow={"points": [(230, 190), (160, 190), (160, 304), (120, 304)]})
s.wire("next", "todo", "read", points=[(474, 100), (540, 100), (540, 158), (582, 158)], narrow={"points": [(76, 364), (76, 404), (136, 404)]})
s.wire("open", "store", "read", points=[(458, 238), (540, 238), (540, 178), (582, 178)], narrow={"points": [(264, 364), (264, 412), (204, 412)]})
s.wire("back", "read", "links", points=[(616, 228), (616, 322), (64, 322), (64, 256)], narrow={"points": [(136, 426), (16, 426), (16, 176), (42, 176)]})

step(
    "A **fetcher** takes the next link and asks the site for the page: 100 KB.",
    s.draw(now=["take", "get"], moves=[go("take", "get", "-get", tag="/roses", ms=2800)]),
)
step(
    "It stores the page **exactly as it came**, and does nothing else with it.",
    s.draw(now="save", badges={"store": ("/roses", "done")}, moves=[go("save", tag="100 KB")]),
)
step(
    "It leaves a short note: this page is ready to be read.",
    s.draw(now="note", values={"todo": ("1 page", "now")}, badges={"store": "/roses"}, moves=[go("note", tag="/roses")]),
)
step(
    "A **reader** takes the note, opens the page and stores its text.",
    s.draw(now=["next", "open"], badges={"store": ("text kept", "done")}, moves=[go("next", tag="/roses"), go("-open", "open", ms=2400)]),
)
step(
    "It sends back the links it found. Only `/tulips` is new.",
    s.draw(now="back", badges={"store": "text kept", "links": ("/tulips", "now")}, moves=[go("back", tag="3 links", ms=2400)]),
)
step(
    "A bug in the reader? **Read the stored pages again.** No site is asked twice.",
    s.draw(now="open", hidden=["take", "get", "save", "note"], badges={"store": ("still there", "done")}, moves=[go("open", tag="/roses", ms=1600)]),
)
