"""The whole news feed, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 330), narrow=(340, 480))
s.part("makers", "browser", (48, 60), (60, 40), name="New posts")
s.part("write", "server", (196, 60), (60, 158), name="Post servers")
s.part("queue", "queue", (346, 60), (60, 290), name="Queue")
s.part("worker", "server", (490, 60), (60, 406), name="Workers")
s.part("follows", "table", (630, 60), (170, 290), name="Follows")
s.part("posts", "database", (346, 160), (170, 158), name="Posts", note="with a cache", caches=True)
s.part("readers", "phone", (48, 256), (280, 40), name="Readers")
s.part("read", "server", (196, 256), (280, 158), name="Feed servers", note="hot posts kept", caches=True)
s.part("feeds", "table", (490, 256), (280, 406), name="Stored feeds", note="500 numbers")
s.wire("in", "makers", "write", narrow={})
s.wire("job", "write", "queue", narrow={})
s.wire("take", "queue", "worker", narrow={})
s.wire("who", "worker", "follows", narrow={"points": [(94, 396), (170, 396), (170, 344)]})
s.wire("save", "write", "posts", points=[(230, 76), (264, 76), (264, 148), (312, 148)], narrow={})
s.wire("copy", "worker", "feeds", leave="bottom", enter="top", narrow={"points": [(94, 414), (240, 414)]})
s.wire("open", "readers", "read", narrow={})
s.wire("get", "read", "posts", points=[(230, 246), (264, 246), (264, 172), (312, 172)], narrow={})
s.wire("list", "read", "feeds", narrow={})
still(
    "Copies are made on the way in, so a page is quick to read on the way out.",
    column(s.draw(now=["open", "list", "get"])),
)
