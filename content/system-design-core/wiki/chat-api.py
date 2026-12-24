"""Three exchanges over one connection: the app starts two of them, the server starts one."""

from visuals import at, column, scene, still

CALLS = [
    ("hello", "after line 317", "new", "what he missed", False),
    ("send", "On the train?", "sent", "message 57", False),
    ("got", "up to line 318", "new", "line 318", True),
]
s = scene(wide=(680, 304), narrow=(340, 314))
s.part("app", "none", (180, 14), (76, 14), name="The app")
s.part("server", "none", (500, 14), (264, 14), name="The server")
values, marks = {}, []
for i, (left, sent, right, back, server_starts) in enumerate(CALLS):
    y, small = 78 + i * 92, 78 + i * 96
    s.part(f"app{i}", "block", at(180, y, size=(190, 64)), at(76, small, size=(136, 64)), name=left)
    s.part(f"server{i}", "block", at(500, y, size=(190, 64)), at(264, small, size=(136, 64)), name=right)
    s.wire(f"w{i}", *((f"server{i}", f"app{i}") if server_starts else (f"app{i}", f"server{i}")))
    values |= {f"app{i}": sent, f"server{i}": back}
still(
    "Two exchanges are started by the app. The last one is started by the server.",
    column(s.draw(now="w2", filled={"server2": 1}, values=values)),
)
