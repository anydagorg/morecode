"""Six programs that are no solutions, and the limit each one meets."""

from visuals import at, go, scene, step

GUARDS = [
    ("time", "Time", "1 s a case"),
    ("memory", "Memory", "256 MB"),
    ("tasks", "Processes", "64 at once"),
    ("net", "Network", "none"),
    ("disk", "Disk", "read only"),
    ("out", "Output", "1 MB"),
]
s = scene(wide=(680, 396), narrow=(340, 440))
s.part("code", "file", at(76, 188), at(170, 36, beside=True), name="Bad programs", note="six of them")
for i, (id, name, _) in enumerate(GUARDS):
    y = 38 + i * 64
    row, col = divmod(i, 2)
    small = (72 if col == 0 else 268, 136 + row * 116)
    s.part(id, "block", at(390, y, size=(200, 54), badge=(180, 0)), at(*small, size=(124, 60), badge=(0, 48)), name=name)
    s.wire(f"w_{id}", "code", id, points=[(108, 198), (200, 198), (200, y), (282, y)] if abs(y - 198) > 1 else [(108, 198), (282, 198)],
           narrow={"points": [(170, 76), (170, small[1]), (142 if col == 0 else 198, small[1])]})
values = {id: value for id, _, value in GUARDS}
SAID = {"time": "stopped", "memory": "killed", "tasks": "65th refused", "net": "no way out", "disk": "can't write", "out": "cut off"}
TRIES = [
    ("time", "again, again", "One never ends. The worker's clock **stops it after a second**."),
    ("memory", "8 GB, please", "One asks for 8 GB. At 256 MB the system **kills it**, and the machine is fine."),
    ("tasks", "copy myself", "One starts copies of itself without end. **Number 65 is refused.**"),
    ("net", "call home", "One wants to send the test cases home. The box has **no network**."),
    ("disk", "delete files", "One deletes what it finds. The disk is **read only**, and gone after the run."),
    ("out", "aaaaaaa…", "One prints for ever and is cut at 1 MB. **It can't change any of its limits.**"),
]
assert [id for id, *_ in TRIES] == list(SAID)
badges = {}
wires = [f"w_{id}" for id, *_ in GUARDS]
for id, tag, say in TRIES:
    badges = badges | {id: SAID[id]}
    step(say, s.draw(now=[f"w_{id}", id], hidden=[w for w in wires if w != f"w_{id}"], values=values, badges=badges, moves=[go(f"w_{id}", tag=tag, ms=1600)]))
