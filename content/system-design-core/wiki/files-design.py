"""The whole file storage service: contents on one way, facts on the other."""

from visuals import at, column, scene, still

s = scene(wide=(690, 408), narrow=(340, 462))
s.part("devices", "browser", (56, 212), (170, 44), name="Devices")
s.part("cdn", "cdn", (300, 96), (78, 196), name="CDN")
s.part("store", "block", at(590, 96, size=(150, 60)), at(84, 378, size=(120, 60)), name="Storage")
s.part("api", "server", (300, 212), (180, 196), name="Servers", note="sign and check")
s.part("files", "database", (590, 212), (268, 374), name="Files", note="and changes")
s.part("notify", "server", (300, 344), (286, 196), name="Notifier")
s.wire("up", "devices", "store", label="uploads", points=[(42, 178), (42, 30), (590, 30), (590, 58)], label_at=(272, 22), narrow={"points": [(128, 34), (14, 34), (14, 318), (52, 318), (52, 340)], "label_at": (40, 26)})
s.wire("fill", "store", "cdn", narrow={"points": [(90, 340), (90, 254)]})
s.wire("down", "cdn", "devices", label="downloads", points=[(264, 96), (72, 96), (72, 178)], label_at=(130, 88), narrow={"points": [(78, 160), (78, 58), (128, 58)], "label_at": (88, 128)})
s.wire("ask", "devices", "api", narrow={"points": [(190, 102), (190, 156)]})
s.wire("check", "api", "store", points=[(334, 200), (450, 200), (450, 108), (507, 108)], narrow={"points": [(166, 271), (166, 300), (120, 300), (120, 340)]})
s.wire("save", "api", "files", points=[(334, 218), (556, 218)], narrow={"points": [(194, 271), (194, 316), (256, 316), (256, 335)]})
s.wire("new", "files", "notify", points=[(590, 287), (590, 344), (334, 344)], narrow={"points": [(286, 335), (286, 254)]})
s.wire("tell", "notify", "devices", points=[(266, 344), (56, 344), (56, 271)], narrow={"points": [(286, 156), (286, 44), (212, 44)]})
still(
    "The thick way carries contents. Our own servers see only names, lists and links.",
    column(s.draw(now=["up", "fill", "down"], filled={"store": 1}, values={"store": "contents"})),
)
