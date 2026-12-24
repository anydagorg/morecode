"""The whole chat service, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(680, 388), narrow=(340, 466))
s.part("phones", "phone", (46, 180), (56, 46), name="Devices")
s.part("push", "cdn", (180, 42), (170, 46), name="Apple, Google")
s.part("notify", "server", (330, 42), (284, 46), name="Notifier")
s.part("balancer", "balancer", (180, 180), (56, 196), name="Balancer")
s.part("chat", "server", (330, 180), (170, 196), name="Chat servers", note="100 of them")
s.part("dir", "cache", at(520, 42, beside=True), (284, 196), name="Directory", note="who is where")
s.part("inbox", "table", at(520, 180, beside=True), (284, 372), name="Inboxes", note="by person")
s.part("history", "server", (330, 312), (56, 372), name="History", note="old messages")
s.part("store", "database", at(520, 312, beside=True), (170, 372), name="Messages", note="by chat")
s.wire("in", "phones", "balancer")
s.wire("to", "balancer", "chat")
s.wire("where", "chat", "dir", shift=(-14, 0), bend=430)
s.wire("line", "chat", "inbox", narrow={"points": [(186, 275), (186, 306), (284, 306), (284, 340)]})
s.wire("save", "chat", "store", shift=(14, -8), bend=430, narrow={"points": [(162, 275), (162, 333)]})
s.wire("old", "balancer", "history", points=[(180, 240), (180, 312), (296, 312)], narrow={})
s.wire("read", "history", "store", shift=(8, 8), narrow={})
s.wire("wake", "chat", "notify", leave="top", enter="bottom", narrow={"points": [(170, 156), (170, 122), (284, 122), (284, 106)]})
s.wire("tell", "notify", "push")
s.wire("knock", "push", "phones", points=[(144, 42), (46, 42), (46, 141)], narrow={})
still(
    "Store the message and its inbox lines, then find the server and deliver.",
    column(s.draw(now=["in", "to", "save", "line", "where"], filled={"dir": 3})),
)
