"""Tomas and then Mia open the shared film: the first trip fills the CDN, the second uses it."""

from visuals import at, go, scene, step

s = scene(wide=(680, 292), narrow=(340, 466))
s.part("tomas", "phone", (60, 66), (60, 66), name="Tomas")
s.part("mia", "phone", (60, 218), (60, 400), name="Mia")
s.part("api", "server", at(330, 60, badge=(84, 0)), at(264, 66, badge=(0, -50)), name="Server")
s.part("cdn", "cdn", at(330, 192, value=(0, 72)), at(60, 212, value=(0, 72)), name="CDN")
s.part("store", "block", at(580, 192, size=(150, 60)), at(262, 212, size=(136, 60)), name="Storage")
s.wire("ask", "tomas", "api", points=[(85, 56), (296, 56)], narrow={"points": [(85, 66), (230, 66)]})
s.wire("get", "tomas", "cdn", points=[(85, 78), (190, 78), (190, 184), (294, 184)], narrow={})
s.wire("mia_get", "mia", "cdn", points=[(85, 218), (190, 218), (190, 200), (294, 200)], narrow={"points": [(60, 361), (60, 306)]})
s.wire("fetch", "cdn", "store")

has = {"filled": {"store": 1}}
film = {"store": "harbour.mov"}
step(
    "Tomas opens the film. The server checks that **it is shared with Tomas**.",
    s.draw(now="ask", hidden="mia_get", values=film | {"cdn": "empty"}, badges={"api": ("allowed", "done")}, moves=[go("ask", tag="GET f7")], **has),
)
step(
    "The answer is a signed link to the **CDN**, good for 5 minutes.",
    s.draw(now="ask", back="ask", hidden="mia_get", values=film | {"cdn": "empty"}, moves=[go("-ask", tag="signed link")], **has),
)
step(
    "The CDN near Tomas doesn't have the film, so it **gets it from storage**.",
    s.draw(
        now=["get", "fetch"], back="fetch", hidden="mia_get", values=film | {"cdn": ("harbour.mov", "now")},
        moves=[go("-fetch", tag="harbour.mov", ms=2000)], **has,
    ),
)
step(
    "It sends the film to Tomas and **keeps a copy**.",
    s.draw(now="get", back="get", hidden="mia_get", values=film | {"cdn": "harbour.mov"}, moves=[go("-get", tag="1 GB", ms=2000)], **has),
)
step(
    "Mia, nearby, gets a link too, and then that copy. **One long trip for both.**",
    s.draw(now="mia_get", back="mia_get", values=film | {"cdn": "harbour.mov"}, moves=[go("-mia_get", tag="1 GB", ms=2000)], **has),
)
