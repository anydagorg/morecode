"""Farah's message on one server: stored, then sent, then delivered."""

from visuals import at, go, scene, step

NUMBER = 57
s = scene(wide=(680, 290), narrow=(340, 400))
s.part("farah", "phone", at(80, 74, badge=(0, -50)), at(60, 74, badge=(6, -50)), name="Farah")
s.part("api", "server", (340, 74), (170, 160), name="Server")
s.part("jonas", "phone", at(600, 74, badge=(0, -50)), at(280, 74, badge=(-6, -50)), name="Jonas")
s.part("store", "database", at(340, 216, value=(88, 0)), at(170, 312, value=(0, 72)), name="Messages")
s.wire("up", "farah", "api", narrow={"leave": "bottom", "enter": "left"})
s.wire("down", "api", "jonas", narrow={"leave": "right", "enter": "bottom"})
s.wire("save", "api", "store")

old, new = {"store": f"last: {NUMBER - 1}"}, {"store": f"last: {NUMBER}"}
step(
    "Farah writes to Jonas. The message goes up her **open connection**.",
    s.draw(now="up", values=old, moves=[go("up", tag="On the train?")]),
)
step(
    f"The server **stores it first**. It is message {NUMBER} of their chat.",
    s.draw(now="save", values={"store": (f"last: {NUMBER}", "now")}, moves=[go("save", tag="On the train?")]),
)
step(
    "Only now does it answer **sent**. The message can't get lost any more.",
    s.draw(now="up", back="up", values=new, badges={"farah": ("sent", "now")}, moves=[go("-up", tag=f"sent, {NUMBER}")]),
)
step(
    "Then it writes to Jonas's open connection. His phone never asked.",
    s.draw(now="down", values=new, badges={"farah": "sent"}, moves=[go("down", tag="On the train?")]),
)
step(
    "His phone answers **got it**, and Farah sees **delivered**.",
    s.draw(
        now=["up", "down"], back=["up", "down"], values=new, badges={"farah": ("delivered", "done"), "jonas": ("got it", "done")},
        moves=[go("-down", "-up", tag="got it", ms=2400)],
    ),
)
