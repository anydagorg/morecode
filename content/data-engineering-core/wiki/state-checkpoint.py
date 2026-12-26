"""A counter saves its counts and its offset together; after a crash it goes back to both."""

from collections import Counter

from visuals import at, go, scene, step

READ = ["Ben", "Mia", "Ben", "Mia", "Ben"]  # partition 1, offsets 40 to 44
FIRST, SAVED = 40, 3  # the checkpoint comes after three clicks
assert Counter(READ[:SAVED]) == {"Ben": 2, "Mia": 1} and Counter(READ) == {"Ben": 3, "Mia": 2}


def counts(n):
    held = Counter(READ[:n])
    return f"Ben {held['Ben']}, Mia {held['Mia']}"


s = scene(wide=(680, 340), narrow=(340, 472))
s.part("log", "none", at(340, 14), at(170, 14), name="partition 1 of clicks")
for i, who in enumerate(READ):
    s.part(f"o{i}", "block", at(80 + i * 130, 60, size=(116, 54)), at(38 + i * 66, 60, size=(60, 54)), name=str(FIRST + i))
s.part("job", "server", at(340, 152, 0.9, beside=True, badge=(-86, -22)), at(170, 148, 0.9, beside=True, badge=(-86, -22)), name="Counter")
s.part("mem", "none", at(180, 214), at(170, 210), name="in memory")
s.part("ck", "none", at(500, 214), at(170, 346), name="checkpoint in storage")
s.part("n", "block", at(116, 268, size=(140, 58)), at(90, 260, size=(140, 56)), name="counts")
s.part("off", "block", at(264, 268, size=(130, 58)), at(250, 260, size=(130, 56)), name="next offset")
s.part("sn", "block", at(432, 268, size=(140, 58)), at(90, 396, size=(140, 56)), name="counts")
s.part("soff", "block", at(580, 268, size=(130, 58)), at(250, 396, size=(130, 56)), name="next offset")
for i in range(len(READ)):
    x, y = 80 + i * 130, 38 + i * 66
    into, level = 340 + (i - 2) * 8, 118 - abs(i - 2) * 6
    slim = 170 + (i - 2) * 8
    s.wire(f"read{i}", f"o{i}", "job", points=[(x, 95), (x, level - 4), (into, level - 4), (into, 121)], narrow={"points": [(y, 95), (y, level - 6), (slim, level - 6), (slim, 116)]})
s.wire("save", "off", "sn", points=[(332, 268), (358, 268)], narrow={"points": [(170, 296), (170, 320)]})
s.wire("back", "sn", "off", points=[(358, 268), (332, 268)], narrow={"points": [(170, 320), (170, 296)]})
WIRES = {"save", "back"} | {f"read{i}" for i in range(len(READ))}


def show(say, read, saved, on=(), bad=(), memory=True, **drawn):
    values = {f"o{i}": who for i, who in enumerate(READ)}
    values |= {"n": counts(read) if memory else "gone", "off": str(FIRST + read) if memory else "gone"}
    values |= {"sn": counts(saved), "soff": str(FIRST + saved)}
    filled = {f"o{i}": 1 for i in range(len(READ))} | {"sn": 1, "soff": 1} | ({"n": 1, "off": 1} if memory else {})
    step(say, s.draw(values=values, filled=filled, now=list(on), bad=list(bad), hidden=sorted(WIRES - set(on) - set(bad)), **drawn))


show("The counter has read three clicks. It now saves a **checkpoint**: its counts and offset 43.", SAVED, SAVED, ["save"], moves=[go("save", tag="copy", ms=1300)])
show("It reads the clicks at 43 and 44: Ben has 3, Mia 2. The checkpoint still says 2 and 1.", 5, SAVED, ["read3", "read4"], moves=[go("read3", tag="Mia", ms=1100), go("read4", tag="Ben", ms=1500)])
show("The counter **crashes**. What it held in memory is gone.", 5, SAVED, memory=False, bad=["job"], badges={"job": ("crashed", "bad")})
show("A new one loads the last checkpoint: the counts **and** the offset, 43, that go with them.", SAVED, SAVED, ["back"], moves=[go("back", tag="copy", ms=1300)])
show("It reads 43 and 44 again: Ben 3, Mia 2. Each click is **in the counts once**.", 5, SAVED, ["read3", "read4"], moves=[go("read3", tag="Mia", ms=1100), go("read4", tag="Ben", ms=1500)])
