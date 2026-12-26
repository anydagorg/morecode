"""A task sorts a partition of 8 GB with 2 GB of memory: it spills three times, then merges."""

from visuals import at, go, scene, step

PARTITION, MEMORY = 8, 2  # GB
PIECES = PARTITION // MEMORY
SPILLS = PIECES - 1  # the last piece can stay in memory
assert (PIECES, SPILLS, SPILLS * MEMORY) == (4, 3, 6)
assert SPILLS * MEMORY * 16 == 96  # when all 16 tasks of a machine do the same

s = scene(wide=(680, 266), narrow=(340, 400))
s.part("todo", "block", at(94, 56, size=(168, 60)), at(76, 40, size=(140, 58)), name="still to read")
s.part("mem", "block", at(340, 56, size=(168, 60)), at(264, 40, size=(140, 58)), name="memory: 2 GB")
s.part("disk", "none", (586, 14), (84, 136), name="Local disk")
for i in range(SPILLS):
    s.part(f"f{i}", "block", at(586, 60 + i * 70, size=(168, 58)), at(84, 180 + i * 66, size=(156, 58)), name=f"file {i + 1}")
    s.wire(f"spill{i}", "mem", f"f{i}", points=[(428, 60), (498, 60)] if i == 0 else [(428, 60 + i * 9), (478 - i * 18, 60 + i * 9), (478 - i * 18, 60 + i * 70), (498, 60 + i * 70)], narrow={"points": [(256 - i * 24, 73), (256 - i * 24, 180 + i * 66), (166, 180 + i * 66)]})
s.part("out", "block", at(94, 206, size=(168, 60)), at(256, 368, size=(156, 58)), name="sorted")
s.wire("read", "todo", "mem", points=[(182, 56), (252, 56)], narrow={"points": [(149, 40), (188, 40)]})
s.wire("merge", "mem", "out", points=[(300, 90), (300, 206), (182, 206)], narrow={"points": [(300, 73), (300, 335)]})
WIRES = {"read", "merge", "spill0", "spill1", "spill2"}


def show(say, todo, mem, files, on=(), out="nothing yet", back=(), **drawn):
    values = {"todo": todo, "mem": mem, "out": out} | {f"f{i}": "2 GB, sorted" if i < files else "none" for i in range(SPILLS)}
    full = {f"f{i}": 1 for i in range(files)} | ({"out": 1} if out != "nothing yet" else {}) | ({"mem": 1} if mem not in ("empty", "empty again") else {})
    step(say, s.draw(values=values, filled=full, now=list(on), back=back, hidden=sorted(WIRES - set(on)), **drawn))


show("One task has to sort **8 GB** of clicks by customer, with **2 GB** of memory.", "8 GB", "empty", 0)
show("It reads until its memory is full. 6 GB are still to come.", "6 GB", "2 GB, full", 0, ["read"], moves=[go("read", tag="2 GB", ms=1600)])
show("So it sorts these 2 GB and writes them to the machine's own disk: a **spill**.", "6 GB", "empty again", 1, ["spill0"], moves=[go("spill0", tag="2 GB", ms=1600)])
show("It does so **twice more**. The last 2 GB can stay in memory.", "nothing", "2 GB, sorted", 3, ["spill1", "spill2"], moves=[go("spill1", ms=1400), go("spill2", ms=1400)])
show(
    "Then it **merges** the four sorted pieces. The answer is right, but 6 GB went to disk and back.",
    "nothing", "merges", 3, ["spill0", "spill1", "spill2", "merge"], out="8 GB, in order", back=["spill0", "spill1", "spill2"],
    moves=[go("-spill0", ms=1400), go("-spill1", ms=1400), go("-spill2", ms=1400)],
)
