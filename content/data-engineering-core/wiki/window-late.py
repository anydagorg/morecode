"""Ben's click of 12:03 arrives after its window has closed. Three things can be done with it."""

from visuals import at, go, scene, step

COUNTED = 3  # as in window-mark: 12:01, 12:02 and 12:04
s = scene(wide=(680, 262), narrow=(340, 392))
s.part("ben", "phone", at(44, 130, badge=(8, -50)), at(70, 40, 0.9, beside=True), name="Ben")
s.part("counter", "server", at(172, 130), at(236, 40, 0.9, beside=True), name="Counter")
Y, SLIM = [42, 130, 218], [170, 258, 346]
WAYS = [("Drop it", "forget the click"), ("Correct it", "send a new count"), ("Set it aside", "keep for tonight")]
for i, (name, what) in enumerate(WAYS):
    s.part(f"d{i}", "block", at(366, Y[i], size=(170, 60)), at(98, SLIM[i], size=(148, 60)), name=name)
    s.part(f"r{i}", "block", at(596, Y[i], size=(160, 60)), at(264, SLIM[i], size=(144, 60)), name="Dashboard")
    s.wire(f"to{i}", "counter", f"d{i}", points=[(204, 118 + i * 12), (240, 118 + i * 12), (240, Y[i]), (275, Y[i])] if i != 1 else [(204, 130), (275, 130)], narrow={"points": [(236, 74), (236, 106), (8, 106), (8, SLIM[i]), (20, SLIM[i])]})
    s.wire(f"so{i}", f"d{i}", f"r{i}", points=[(457, Y[i]), (510, Y[i])], narrow={"points": [(175, SLIM[i]), (189, SLIM[i])]})
s.wire("click", "ben", "counter", points=[(68, 130), (140, 130)], narrow={"points": [(130, 40), (204, 40)]})
WIRES = {f"{kind}{i}" for kind in ("to", "so") for i in range(3)} | {"click"}
result = [f"{COUNTED} clicks"] * 3


def show(say, on=(), full=None, **drawn):
    values = {f"d{i}": what for i, (_, what) in enumerate(WAYS)} | {f"r{i}": text for i, text in enumerate(result)}
    step(say, s.draw(values=values, now=list(on), hidden=sorted(WIRES - set(on)), filled={full: 1} if full else {}, **drawn))


show("12:00 to 12:05 is closed. The dashboard says **3 clicks** on the pen.")
show("12:11. Ben's click of 12:03 arrives. The watermark is past 12:05, so the click is **late**.", ["click"], moves=[go("click", tag="12:03", ms=1400)])
show("**Drop it**: the result stays 3, and one click is missing. Count how many you drop.", ["to0"], "d0", moves=[go("to0", tag="12:03", ms=1400)])
result[1] = f"{COUNTED + 1} clicks"
show("**Correct it**: the counter has kept its count a little longer. It sends a new result, 4.", ["to1", "so1"], "d1", moves=[go("to1", "so1", tag="12:03", ms=2000)])
result[2] = f"{COUNTED + 1} from tonight"
show("**Set it aside**: late clicks go to a table of their own, and a job at night adds them.", ["to2", "so2"], "d2", moves=[go("to2", "so2", tag="12:03", ms=2000)])
