"""Elif uploads a film: a row, the bytes straight to storage, the work, and only then `ready`."""

from visuals import at, go, scene, step

s = scene(wide=(690, 334), narrow=(340, 466))
s.part("elif", "browser", (70, 60), (72, 46), name="Elif")
s.part("api", "server", (310, 60), (264, 50), name="Server")
s.part("videos", "database", at(550, 60, value=(80, 0)), at(264, 204, value=(0, 72)), name="Videos")
s.part("store", "block", at(110, 226, size=(170, 64)), at(80, 204, size=(144, 64)), name="Storage")
s.part("queue", "queue", (340, 226), (80, 392), name="Queue")
s.part("workers", "server", (550, 226), (264, 392), name="Workers")
s.wire("ask", "elif", "api", narrow={"points": [(114, 50), (230, 50)]})
s.wire("save", "api", "videos", narrow={})
s.wire("put", "elif", "store", points=[(70, 120), (70, 186)], narrow={"points": [(72, 106), (72, 164)]})
s.wire("event", "store", "queue", narrow={"points": [(80, 244), (80, 368)]})
s.wire("take", "queue", "workers", narrow={"points": [(124, 402), (230, 402)]})
s.wire("write", "workers", "store", points=[(550, 286), (550, 314), (110, 314), (110, 266)], narrow={"points": [(230, 380), (178, 380), (178, 204), (160, 204)]})
s.wire("ready", "workers", "videos", points=[(550, 186), (550, 122)], narrow={"points": [(264, 352), (264, 290)]})

film = {"store": "wheel.mov"}
step(
    "Elif adds a 1.2 GB film. The server writes a row and returns **signed links**.",
    s.draw(now=["ask", "save"], values={"videos": ("uploading", "now"), "store": "empty"}, moves=[go("ask", "save", tag="wheel.mov", ms=2200)]),
)
step(
    "The film goes **straight to storage**, in pieces.",
    s.draw(now="put", filled={"store": 1}, values=film | {"videos": "uploading"}, moves=[go("put", tag="1.2 GB", ms=2400)]),
)
step(
    "The storage reports that it is there, and that puts **a job** in the queue.",
    s.draw(now="event", filled={"store": 1}, values=film | {"videos": "uploading"}, moves=[go("event", tag="wheel.mov")]),
)
step(
    "Workers turn the film into **segments in three sizes** and save them.",
    s.draw(now=["take", "write"], filled={"store": 1}, values={"store": ("+ segments", "now"), "videos": "processing"}, moves=[go("take", "write", tag="v31", ms=2800)]),
)
step(
    "Then the row says **ready**. Elif could close the laptop after the upload.",
    s.draw(now="ready", filled={"store": 1}, values={"store": "+ segments", "videos": ("ready", "done")}, moves=[go("ready", tag="ready")]),
)
