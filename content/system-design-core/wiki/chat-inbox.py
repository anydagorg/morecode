"""A message for a phone in a tunnel: it waits as a line of the inbox until the phone has it."""

from visuals import at, go, scene, step

READ, NEW = 318, 319
assert NEW == READ + 1
s = scene(wide=(680, 290), narrow=(340, 400))
s.part("farah", "phone", at(80, 74, badge=(0, -50)), at(60, 74, badge=(6, -50)), name="Farah")
s.part("api", "server", (340, 74), (170, 160), name="Server")
s.part("jonas", "phone", at(600, 74, badge=(0, -50)), at(280, 74, badge=(-6, -50)), name="Jonas")
s.part("inbox", "table", at(340, 216, value=(116, 0)), at(170, 312, value=(0, 72)), name="Jonas's inbox")
s.wire("up", "farah", "api", narrow={"leave": "bottom", "enter": "left"})
s.wire("down", "api", "jonas", narrow={"leave": "right", "enter": "bottom"})
s.wire("line", "api", "inbox")
gone = {"jonas": ("offline", "bad")}

step(
    f"Jonas is in a tunnel. His phone has his inbox up to **line {READ}**.",
    s.draw(open="down", values={"inbox": f"last: {READ}"}, badges=gone),
)
step(
    f'Farah writes "Where are you?". It is stored, and becomes **line {NEW}**.',
    s.draw(now=["up", "line"], open="down", values={"inbox": (f"last: {NEW}", "now")}, badges=gone, moves=[go("up", "line", tag="Where are you?", ms=2400)]),
)
step(
    "She sees **sent**. The line waits, for an hour or for a week.",
    s.draw(now="up", back="up", open="down", values={"inbox": f"last: {NEW}"}, badges=gone | {"farah": ("sent", "now")}, moves=[go("-up", tag="sent")]),
)
step(
    f"Back online, his phone connects and says: I have everything **up to {READ}**.",
    s.draw(now="down", back="down", values={"inbox": f"last: {NEW}"}, badges={"farah": "sent"}, moves=[go("-down", tag=f"after {READ}?")]),
)
step(
    f"It gets line {NEW}. If the connection breaks now, it asks the same again.",
    s.draw(now=["line", "down"], values={"inbox": f"last: {NEW}"}, badges={"farah": "sent"}, moves=[go("-line", "down", tag="Where are you?", ms=2400)], back="line"),
)
step(
    f"It answers **got {NEW}**. Only after that may the line be deleted.",
    s.draw(
        now=["down", "line"], back="down", values={"inbox": (f"phone has {NEW}", "done")}, badges={"farah": ("delivered", "done")},
        moves=[go("-down", "line", tag=f"got {NEW}", ms=2400)],
    ),
)
