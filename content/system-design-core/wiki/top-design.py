"""The whole top K service."""

from visuals import at, column, scene, still

s = scene(wide=(690, 324), narrow=(340, 412))
s.part("views", "phone", (54, 64), (54, 40), name="Views")
s.part("log", "queue", (232, 64), (168, 40), name="Log", note="split by video")
s.part("counters", "server", (420, 64), (284, 40), name="Counters", note="20 of them")
s.part("merge", "server", (620, 64), (284, 180), name="Merger", note="top 100")
s.part("boxes", "file", (420, 208), (168, 180), name="Old boxes", note="114, on disk")
s.part("lists", "cache", (620, 208), (284, 320), name="Lists", note="4, in memory")
s.part("reader", "browser", (54, 208), (54, 180), name="Readers")
s.part("app", "server", (232, 208), (54, 320), name="App servers", note="a few")
s.wire("in", "views", "log", narrow={})
s.wire("read", "log", "counters", narrow={})
s.wire("send", "counters", "merge", narrow={})
s.wire("keep", "counters", "boxes", narrow={"points": [(262, 114), (262, 128), (168, 128), (168, 144)]})
s.wire("save", "merge", "lists", narrow={})
s.wire("look", "reader", "app", narrow={})
s.wire("ask", "app", "lists", points=[(232, 283), (232, 306), (620, 306), (620, 283)], narrow={})
still(
    "Counters and merger make new lists every minute. Readers see finished ones.",
    column(s.draw(now=["in", "read", "send", "save"], filled={"lists": 3})),
)
