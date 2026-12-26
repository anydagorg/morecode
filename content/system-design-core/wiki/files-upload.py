"""Ines uploads a film: a row, a signed link, the bytes straight to storage, and a check."""

from visuals import at, go, scene, step

s = scene(wide=(680, 280), narrow=(340, 350))
s.part("ines", "browser", at(70, 74), at(70, 50), name="Ines")
s.part("api", "server", (330, 74), (264, 56), name="Server")
s.part("files", "database", at(570, 74, value=(0, 72)), at(264, 236, value=(0, 72)), name="Files")
s.part("store", "block", at(330, 230, size=(180, 60)), at(76, 236, size=(140, 60)), name="Storage")
s.wire("ask", "ines", "api", narrow={"points": [(112, 50), (230, 50)]})
s.wire("save", "api", "files")
s.wire("put", "ines", "store", points=[(70, 134), (70, 230), (232, 230)], narrow={"points": [(50, 110), (50, 198)]})
s.wire("check", "api", "store", narrow={"points": [(244, 114), (244, 156), (104, 156), (104, 198)]})

sending, ready = {"files": "uploading"}, {"files": ("ready", "done")}
step(
    "Ines adds a 1 GB film. The app sends **only its name and size**.",
    s.draw(now=["ask", "save"], values={"files": ("uploading", "now"), "store": "empty"}, moves=[go("ask", "save", tag="name and size", ms=2200)]),
)
step(
    "The server answers with a **signed link**: one file, one place, 15 minutes.",
    s.draw(now="ask", back="ask", values=sending | {"store": "empty"}, moves=[go("-ask", tag="signed link")]),
)
step(
    "The film goes **straight to storage**. Our servers never carry it.",
    s.draw(now="put", filled={"store": 1}, values=sending | {"store": "harbour.mov"}, moves=[go("put", tag="1 GB", ms=2600)]),
)
step(
    "The app says it is done. The server **asks the storage** if that is true.",
    s.draw(now=["ask", "check"], filled={"store": 1}, values=sending | {"store": "harbour.mov"}, moves=[go("ask", "check", tag="done?", ms=2200)]),
)
step(
    "Only now is the file **ready**, so nobody ever opens half a film.",
    s.draw(now="save", filled={"store": 1}, values=ready | {"store": "harbour.mov"}, moves=[go("save", tag="ready")]),
)
