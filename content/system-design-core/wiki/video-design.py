"""The whole video service: the bytes on one side, the facts on the other."""

from visuals import at, column, scene, still

s = scene(wide=(690, 318), narrow=(340, 480))
s.part("videos", "database", (52, 80), (72, 44), name="Videos", note="what is ready")
s.part("api", "server", (52, 246), (264, 44), name="Servers")
s.part("makers", "browser", (206, 80), (72, 164), name="Uploads")
s.part("viewers", "phone", (206, 246), (264, 164), name="Viewers")
s.part("store", "block", at(372, 80, size=(140, 64)), at(88, 284, size=(124, 60)), name="Storage")
s.part("cdn", "cdn", (372, 246), (264, 284), name="CDN")
s.part("queue", "queue", (524, 80), (72, 396), name="Queue")
s.part("workers", "server", (640, 80), (210, 396), name="Workers", note="20 per video")
s.wire("save", "api", "videos", points=[(38, 206), (38, 158)], narrow={"points": [(230, 34), (106, 34)]})
s.wire("add", "makers", "api", points=[(206, 140), (206, 180), (66, 180), (66, 206)], narrow={"points": [(114, 156), (168, 156), (168, 54), (230, 54)]})
s.wire("ask", "viewers", "api", narrow={"points": [(264, 125), (264, 103)]})
s.wire("put", "makers", "store", narrow={"points": [(72, 222), (72, 246)]})
s.wire("event", "store", "queue", narrow={"points": [(72, 322), (72, 372)]})
s.wire("take", "queue", "workers", narrow={"points": [(116, 404), (176, 404)]})
s.wire("write", "workers", "store", points=[(640, 156), (640, 180), (412, 180), (412, 120)], narrow={"points": [(210, 356), (210, 338), (120, 338), (120, 322)]})
s.wire("fill", "store", "cdn", points=[(350, 120), (350, 210)], narrow={"points": [(158, 284), (228, 284)]})
s.wire("watch", "cdn", "viewers", narrow={"points": [(264, 248), (264, 222)]})
s.wire("ready", "workers", "videos", points=[(640, 40), (640, 14), (52, 14), (52, 41)], narrow={"points": [(244, 396), (330, 396), (330, 470), (8, 470), (8, 44), (38, 44)]})
still(
    "The work is done once, after the upload. Each view is only a copy from the CDN.",
    column(s.draw(now=["fill", "watch"], filled={"store": 1}, values={"store": "in 3 sizes"})),
)
