"""The pen's price changes at 18:00. A basket event of 17:59 that arrives at 18:01 takes which?"""

from visuals import at, go, scene, step

OLD, NEW, PENS = 15, 17, 2
MADE, CAME, WAIT = 17 * 60 + 59, 18 * 60 + 1, 3  # minutes of the day, and the watermark's wait
assert (PENS * OLD, PENS * NEW) == (30, 34)
assert MADE > CAME - WAIT  # the watermark has not passed it: the event is not late

s = scene(wide=(680, 300), narrow=(340, 430))
s.part("phone", "phone", at(60, 80, 0.9), at(50, 48, 0.9), name="Ben")
s.part("job", "server", at(300, 80, 0.9, beside=True, badge=(-100, -20)), at(170, 48, 0.9, beside=True), name="Job")
s.part("clock", "clock", at(60, 210, 0.8, value=(0, 46)), at(290, 140, 0.8, value=(0, 46)))
s.part("hist", "none", at(300, 160), at(100, 140), name="price of a pen")
s.part("p1", "block", at(222, 222, size=(150, 58)), at(90, 190, size=(150, 56)), name="until 18:00")
s.part("p2", "block", at(382, 222, size=(150, 58)), at(90, 254, size=(150, 56)), name="from 18:00")
s.part("res", "block", at(578, 80, size=(180, 62), badge=(0, -50)), at(170, 370, size=(190, 62), badge=(0, -48)), name="Ben's 2 pens")
s.wire("in", "phone", "job", points=[(86, 80), (266, 80)], narrow={"points": [(76, 48), (136, 48)]})
s.wire("look1", "p1", "job", points=[(222, 190), (222, 130), (286, 130), (286, 112)], narrow={"points": [(166, 190), (180, 190), (180, 82)]})
s.wire("look2", "p2", "job", points=[(382, 190), (382, 130), (314, 130), (314, 112)], narrow={"points": [(166, 254), (190, 254), (190, 82)]})
s.wire("out", "job", "res", points=[(360, 80), (486, 80)], narrow={"points": [(150, 82), (150, 100), (10, 100), (10, 370), (72, 370)]})
WIRES = {"in", "look1", "look2", "out"}


def show(say, time, value=None, on=(), versions=(0, 1), bad=(), **drawn):
    values = {"clock": time, "p1": f"€{OLD}" if 0 in versions else "dropped", "p2": f"€{NEW}", "res": value or "not yet"}
    filled = {f"p{i + 1}": 1 for i in versions} | ({"res": 1} if value else {})
    step(say, s.draw(values=values, filled=filled, now=list(on), bad=list(bad), hidden=sorted(WIRES - set(on) - set(bad)), **drawn))


show("The pen's price goes from €15 to €17 at 18:00. The job keeps **both**, with their times.", "18:00")
show("At 17:59 Ben puts 2 pens in the basket. The event carries no price, and it arrives at 18:01.", "18:01", on=["in"], moves=[go("in", tag="2 pens, 17:59", ms=1500)])
show("Taking the price **now**, by the job's own clock, gives €34. Ben was shown €15 a pen.", "18:01", f"€{PENS * NEW}", ["look2", "out"], bad=["res"], badges={"res": ("wrong price", "bad")})
show("Taking the price **at the event's time**, 17:59, gives €30. This is a temporal join.", "18:01", f"€{PENS * OLD}", ["look1", "out"], moves=[go("look1", tag="€15", ms=1100), go("out", tag="€30", ms=1300)])
show("Once no event from before 18:00 can still come, by the watermark, **€15 is dropped**.", "18:05", f"€{PENS * OLD}", versions=(1,))
