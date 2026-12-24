"""Lena publishes a post: stored, answered, and then copied to the feed of each follower."""

from visuals import at, go, scene, step

FEEDS = ["Sam", "Noor", "Ivy"]
s = scene(wide=(690, 394), narrow=(340, 478))
s.part("lena", "phone", at(50, 50, badge=(0, 74)), at(50, 46, badge=(0, 76)), name="Lena")
s.part("api", "server", (200, 50), (170, 46), name="Post server")
s.part("posts", "database", at(370, 50, value=(66, 0)), at(284, 46, value=(0, 72)), name="Posts")
s.part("queue", "queue", at(200, 184, value=(0, 68)), at(50, 226, value=(0, 68)), name="Queue")
s.part("worker", "server", at(370, 184, badge=(0, -52)), at(170, 226, badge=(0, -50)), name="Worker")
s.part("follows", "table", at(370, 322, value=(-84, 0)), at(284, 226, value=(0, 74)), name="Follows")
for i, name in enumerate(FEEDS):
    s.part(f"f{i}", "table", at(560, 76 + i * 108, 0.9, value=(74, 0)), at(50 + i * 120, 392, 0.9, value=(0, 66)), name=f"{name}'s feed")
s.wire("ask", "lena", "api")
s.wire("save", "api", "posts")
s.wire("job", "api", "queue", narrow={"points": [(170, 104), (170, 154), (50, 154), (50, 202)]})
s.wire("take", "queue", "worker")
s.wire("who", "worker", "follows", narrow={})
for i in range(3):
    y = 76 + i * 108
    s.wire(
        f"copy{i}", "worker", f"f{i}", points=[(404, 174 + i * 10), (464, 174 + i * 10), (464, y), (523, y)] if i != 1 else [(404, y), (523, y)],
        narrow={"points": [(158 + i * 12, 284), (158 + i * 12, 322), (50 + i * 120, 322), (50 + i * 120, 356)] if i != 1 else [(170, 284), (170, 356)]},
    )
copies = [f"copy{i}" for i in range(3)]
old = {f"f{i}": "117" for i in range(3)}
new = {f"f{i}": ("118", "now") for i in range(3)}

step(
    "Lena posts a kingfisher. The server stores it as **post 118**.",
    s.draw(now=["ask", "save"], values=old | {"posts": ("118", "now")}, moves=[go("ask", "save", tag="kingfisher", ms=2200)]),
)
step(
    "It leaves a job in the queue and answers. **Lena doesn't wait** for the copies.",
    s.draw(now=["ask", "job"], back="ask", values=old | {"posts": "118", "queue": "118"}, badges={"lena": ("posted", "done")}, moves=[go("job", tag="118"), go("-ask", tag="201")]),
)
step(
    "A worker takes the job and asks who follows Lena: **200 people**.",
    s.draw(now=["take", "who"], values=old | {"posts": "118", "follows": "200 rows"}, moves=[go("take", "who", tag="Lena?", ms=2200)]),
)
step(
    "It writes the number 118 at the top of each of the **200 feeds**.",
    s.draw(now=copies, values=new | {"posts": "118", "follows": "200 rows"}, badges={"worker": ("200 copies", "now")}, moves=[go(wire, tag="118") for wire in copies]),
)
step(
    "Noor's feed is ready **before** Noor opens the app. That is what the copies buy.",
    s.draw(done="f1", values={f"f{i}": "118" for i in range(3)} | {"posts": "118", "follows": "200 rows"}),
)
