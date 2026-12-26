"""The whole store: any machine takes the call, three keep the key, and what is inside each."""

from visuals import at, column, scene, still

s = scene(wide=(690, 372), narrow=(340, 480))
s.part("apps", "phone", (56, 150), (56, 44), name="Apps", note="join versions")
s.part("balancer", "balancer", (168, 150), (170, 44), name="Balancer")
s.part("any", "server", (284, 150), (284, 44), name="Any machine", note="waits for 2")
for number, y, x in ((7, 44, 56), (12, 150, 170), (3, 256, 284)):
    s.part(f"m{number}", "database", at(430, y, 0.86), at(x, 200, 0.86), name=f"Machine {number}")
s.part("spare", "database", at(284, 288, 0.86), at(284, 326, 0.86), name="Machine 16", note="keeps hints")
s.part("log", "file", at(606, 44, 0.86), at(56, 326, 0.86), name="Log", note="in each machine")
s.part("mem", "block", at(606, 174, size=(124, 56)), at(74, 446, size=(124, 56)), name="Memory")
s.part("files", "block", at(606, 286, size=(124, 56)), at(258, 446, size=(124, 56)), name="Sorted files")
s.wire("in", "apps", "balancer")
s.wire("to", "balancer", "any")
s.wire("c7", "any", "m7", points=[(318, 140), (358, 140), (358, 44), (400, 44)], narrow={"points": [(270, 119), (270, 134), (56, 134), (56, 165)]})
s.wire("c12", "any", "m12", points=[(318, 150), (400, 150)], narrow={"points": [(282, 119), (282, 148), (170, 148), (170, 165)]})
s.wire("c3", "any", "m3", points=[(318, 160), (358, 160), (358, 256), (400, 256)], narrow={"points": [(294, 119), (294, 165)]})
s.wire("hint", "any", "spare", narrow={"points": [(306, 119), (306, 140), (332, 140), (332, 326), (314, 326)]})
s.wire("write", "m7", "log", narrow={})
s.wire("then", "log", "mem", points=[(606, 115), (606, 138)], narrow={"points": [(56, 396), (56, 410)]})
s.wire("flush", "mem", "files", points=[(606, 210), (606, 250)], narrow={})
still(
    "Any machine takes a call, three keep the key, and two answers are enough.",
    column(s.draw(now=["c7", "c12", "c3"], open="hint", filled={"mem": 1}, values={"mem": "newest keys", "files": "all the rest"})),
)
