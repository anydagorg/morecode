"""The three layers an interview needs, and what lives on each."""

from visuals import at, column, scene, still

# Of each layer: its number and name, and its blocks, the default first.
LAYERS = [
    (
        ("L7", "application"),
        [("HTTP", "pages, APIs"), ("WebSocket", "two-way"), ("gRPC", "binary"), ("WebRTC", "calls"), ("DNS", "names")],
    ),
    (("L4", "transport"), [("TCP", "in order"), ("UDP", "fast"), ("QUIC", "over UDP")]),
    (("L3", "network"), [("IP", "addresses"), ("InfiniBand", "AI clusters")]),
]
SIZE = (104, 60)
# In the narrow layout a layer has its name on top, and its default in the last row, over the next one.
NARROW = {
    "l7": (170, 14), "websocket": (58, 70), "grpc": (170, 70), "webrtc": (282, 70), "http": (58, 136), "dns": (170, 136),
    "l4": (170, 184), "tcp": (58, 240), "udp": (170, 240), "quic": (282, 240),
    "l3": (170, 288), "ip": (58, 344), "infiniband": (170, 344),
}

s = scene(wide=(690, 256), narrow=(340, 378))
values = {}
for n, ((layer, name), blocks) in enumerate(LAYERS):
    y = 36 + n * 92
    s.part(layer.lower(), "none", (50, y - 4), NARROW[layer.lower()], name=layer, note=name)
    for i, (what, does) in enumerate(blocks):
        id = what.lower()
        s.part(id, "block", at(166 + i * 114, y, size=SIZE), at(*NARROW[id], size=SIZE), name=what)
        values[id] = does
s.wire("on4", "http", "tcp", points=[(166, 70), (166, 94)], narrow={"points": [(58, 170), (58, 206)]})
s.wire("on3", "tcp", "ip", points=[(166, 162), (166, 186)], narrow={"points": [(58, 274), (58, 310)]})

still(
    "Each layer stands on the one below. The solid ones are the usual choice.",
    column(s.draw(now=["on4", "on3"], filled={"http": 1, "tcp": 1, "ip": 1}, values=values)),
)
