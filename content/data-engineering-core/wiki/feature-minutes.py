"""Iris's clicks of the last ten minutes, counted as they come, for both stores."""

from visuals import at, go, scene, step

CLICKS = {901: 12, 902: 15, 903: 19}  # the minute after 14:00


def counted(now):
    """The clicks of the ten minutes before `now`."""
    return sum(now - 10 < at_ <= now for at_ in CLICKS.values())


assert [counted(m) for m in (12, 15, 19, 20, 22)] == [1, 2, 3, 3, 2]

s = scene(wide=(690, 280), narrow=(340, 440))
s.part("app", "browser", at(54, 72, badge=(0, -44)), at(52, 60, badge=(6, -44)), name="Shop")
s.part("log", "queue", at(190, 72), at(170, 60), name="clicks")
s.part("job", "server", at(330, 72), at(170, 184), name="Stream job")
s.part("now", "block", at(566, 72, size=(200, 70), badge=(0, -48)), at(92, 330, size=(160, 64), badge=(0, 46)), name="features_now")
s.part("values", "block", at(566, 206, size=(200, 70), badge=(0, 50)), at(258, 330, size=(150, 64), badge=(0, 46)), name="feature_values")
s.part("clock", "clock", at(54, 206, value=(0, 40)), at(290, 60, 0.9, value=(0, 40)))
s.wire("send", "app", "log")
s.wire("take", "log", "job", narrow={"points": [(170, 124), (170, 144)]})
s.wire("fast", "job", "now", points=[(364, 72), (462, 72)], narrow={"points": [(136, 184), (92, 184), (92, 290)]})
s.wire("keep", "job", "values", points=[(330, 130), (330, 206), (462, 206)], narrow={"points": [(204, 184), (258, 184), (258, 290)]})
VALUES = {"now": "no clicks", "values": "to last night"}


def show(say, time, values=None, **drawn):
    VALUES.update(values or {})
    step(say, s.draw(values=VALUES | {"clock": time}, **drawn))


show("Tuesday, 14:12. Iris looks at a pen, **click 901**. A nightly job could count it only at 02:20.", "14:12", now="app", badges={"app": "901"})
show("The stream job counts her clicks of the last 10 minutes, and writes **1** within seconds.", "14:12", {"now": "1 click", "values": "1, from 14:12"}, now=["send", "take", "fast", "keep"], moves=[go("send", "take", "fast", tag="901", ms=2400)])
show("Clicks 902 and 903 follow. Online the new number replaces the old one, and **offline each stays**.", "14:19", {"now": "3 clicks", "values": "1, 2, 3"}, now=["send", "take", "fast", "keep"], badges={"values": ("3 rows", "done")}, moves=[go("send", "take", "fast", tag="903", ms=2400)])
show("When she opens her basket at 14:20, the page reads **3**.", "14:20", now="now", badges={"now": ("read: 3", "done")})
show("At 14:22 the click of 14:12 gets too old. **No event says so**: the job's own clock does.", "14:22", {"now": "2 clicks", "values": "1, 2, 3, 2"}, now=["fast", "keep"], badges={"values": ("4 rows", "done")}, moves=[go("fast", tag="2")])
