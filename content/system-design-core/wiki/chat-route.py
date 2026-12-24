"""A message from a phone on server 8 to a phone on server 62, by way of the directory."""

from visuals import at, go, scene, step

s = scene(wide=(680, 304), narrow=(340, 440))
s.part("farah", "phone", (52, 214), (60, 344), name="Farah")
s.part("s8", "server", at(212, 214, badge=(0, -54)), at(60, 196, badge=(6, -54)), name="Server 8")
s.part("dir", "cache", at(340, 50, value=(102, 0)), at(170, 46, value=(102, 0)), name="Directory")
s.part("s62", "server", at(468, 214, badge=(0, -54)), at(280, 196, badge=(-16, -54)), name="Server 62")
s.part("jonas", "phone", at(628, 214, badge=(0, -50)), at(280, 344, badge=(0, 74)), name="Jonas")
s.wire("up", "farah", "s8")
s.wire("ask", "s8", "dir", points=[(246, 196), (276, 196), (276, 50), (302, 50)], narrow={"points": [(94, 180), (150, 180), (150, 108)]})
s.wire("hop", "s8", "s62", shift=(10, 10), narrow={"shift": (10, 10)})
s.wire("down", "s62", "jonas")
where = {"dir": "server 62"}
kept = {"s8": ("stored", "done")}

step(
    "Farah's connection ends at server 8, and Jonas's ends at **server 62**.",
    s.draw(now=["up", "down"], hidden=["ask", "hop"], filled={"dir": 3}),
)
step(
    "Server 8 gets her message and **stores it first**, as always.",
    s.draw(now="up", hidden=["ask", "hop"], filled={"dir": 3}, badges=kept, moves=[go("up", tag="On the train?")]),
)
step(
    "Then it asks the **directory** where Jonas's phone is.",
    s.draw(now="ask", hidden="hop", filled={"dir": 3}, values={"dir": ("server 62", "now")}, badges=kept, moves=[go("ask", tag="Jonas?", round=True, ms=2000)]),
)
step(
    "It hands the message to server 62, the only one that can reach him.",
    s.draw(now="hop", filled={"dir": 3}, values=where, badges=kept, moves=[go("hop", tag="On the train?")]),
)
step(
    "Server 62 writes it to his connection. If this fails, **his inbox has it**.",
    s.draw(now="down", filled={"dir": 3}, values=where, badges=kept | {"jonas": ("arrived", "done")}, moves=[go("down", tag="On the train?")]),
)
