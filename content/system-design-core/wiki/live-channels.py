"""One channel for each video: a comment goes to the servers that asked for it, and to no other."""

from visuals import at, go, scene, step

SERVERS, EACH = 20, 50_000
assert SERVERS * EACH == 1_000_000
MINA = "48,200"
NAMES = [("Server 1", "comet"), (f"Server {SERVERS}", "comet"), (f"Server {SERVERS + 1}", "rye")]

s = scene(wide=(690, 404), narrow=(340, 446))
s.part("api", "server", at(56, 174), at(56, 44), name="Comment server")
s.part("ch", "queue", at(226, 174, value=(0, 72)), at(204, 44, value=(86, 0)), name="Channels")
for i, (name, _) in enumerate(NAMES):
    y, small = 38 + i * 136, 184
    s.part(f"s{i}", "server", at(430, y, 0.9, value=(0, 66)), at(56 + i * 114, small, 0.9, value=(0, 66)), name=name)
    s.part(f"v{i}", "phone", at(620, y, 0.9), at(56 + i * 114, 354, 0.9), name="50,000" if i < 2 else "150", note="viewers")
s.wire("in", "api", "ch", narrow={})
for i in range(3):
    y, x = 38 + i * 136, 56 + i * 114
    s.wire(
        f"c{i}", "ch", f"s{i}", points=[(270, 162 + i * 12), (330, 162 + i * 12), (330, y), (398, y)] if i != 1 else [(270, y), (398, y)],
        narrow={"points": [(192 + i * 12, 102), (192 + i * 12, 118 + i % 2 * 8), (x, 118 + i % 2 * 8), (x, 147)]},
    )
    s.wire(f"o{i}", f"s{i}", f"v{i}", narrow={"points": [(x, 266), (x, 318)]})
comet, rye = ["c0", "c1"], "c2"
out = ["o0", "o1"]
held = {f"s{i}": channel for i, (_, channel) in enumerate(NAMES)}

step(
    "A server with viewers of Comet Night **asks for the channel** `comet`.",
    s.draw(now=comet, back=comet, open=rye, values={"s0": ("comet", "now"), "s1": ("comet", "now")}, moves=[go("-c0", tag="comet"), go("-c1")]),
)
step(
    "Server 21 has the viewers of Rye at six, so it asks for `rye`.",
    s.draw(now=rye, back=rye, values=held | {"s2": ("rye", "now")}, moves=[go("-c2", tag="rye")]),
)
step(
    f"Mina's comment {MINA} is published **once**, on the channel `comet`.",
    s.draw(now="in", values=held | {"ch": (MINA, "now")}, moves=[go("in", tag=MINA)]),
)
step(
    f"The channel hands it to the **{SERVERS} servers that asked**. Server 21 gets nothing.",
    s.draw(now=comet, open=rye, values=held | {"ch": MINA}, moves=[go("c0", tag=MINA), go("c1")]),
)
step(
    f"Each of the {SERVERS} sends it to its **50,000 viewers**. That makes a million.",
    s.draw(now=out, open=rye, values=held, moves=[go("o0", tag=MINA), go("o1")]),
)
