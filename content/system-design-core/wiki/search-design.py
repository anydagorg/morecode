"""The whole post search, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 404), narrow=(340, 478))
s.part("events", "phone", (52, 60), (52, 40), name="Posts, likes")
s.part("log", "queue", (190, 60), (170, 40), name="Log")
s.part("indexer", "server", (350, 60), (290, 40), name="Indexer", note="cuts words")
s.part("counter", "server", (350, 196), (170, 156), name="Like counter", note="every 10 s")
s.part("index", "cache", (522, 60), (290, 192), name="Index", note="40 servers")
s.part("files", "file", (650, 60), (290, 330), name="Full lists", note="in files")
s.part("counts", "database", (522, 196), (52, 156), name="Real counts", note="and texts")
s.part("people", "browser", (44, 326), at(112, 446, beside=True), name="Searches")
s.part("saved", "cache", (190, 326), (56, 330), name="Saved answers", note="for 30 s")
s.part("search", "server", (350, 326), (170, 330), name="Search", note="servers")
s.wire("in", "events", "log", narrow={})
s.wire("posts", "log", "indexer", narrow={})
s.wire("likes", "log", "counter", points=[(190, 121), (190, 196), (316, 196)], narrow={})
s.wire("add", "indexer", "index", narrow={})
s.wire("move", "counter", "index", points=[(384, 186), (440, 186), (440, 74), (484, 74)], narrow={"points": [(204, 156), (228, 156), (228, 184), (252, 184)]})
s.wire("count", "counter", "counts", points=[(384, 206), (488, 206)], narrow={})
s.wire("night", "index", "files", narrow={})
s.wire("ask", "people", "saved", narrow={"points": [(70, 446), (56, 446), (56, 409)]})
s.wire("miss", "saved", "search", narrow={})
s.wire("look", "search", "index", points=[(384, 328), (590, 328), (590, 74), (560, 74)], narrow={"points": [(180, 288), (180, 262), (228, 262), (228, 202), (252, 202)]})
s.wire("right", "search", "counts", points=[(384, 312), (522, 312), (522, 275)], narrow={"points": [(160, 288), (160, 262), (52, 262), (52, 235)]})
s.wire("rare", "search", "files", points=[(384, 344), (650, 344), (650, 139)], narrow={})
still(
    "Searches read the index, then put the likes right. Nobody waits for the writing.",
    column(s.draw(now=["ask", "miss", "look", "right"])),
)
