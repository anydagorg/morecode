"""A load whose script stops before it notes that it is done, and runs again: appending doubles the
rows, replacing the day doesn't."""

from visuals import at, go, scene, step

SALES = {"5101": 20, "5102": 39, "5103": 8}  # goods, in euros
ONCE, SUM = len(SALES), sum(SALES.values())
assert (ONCE, SUM) == (3, 67) and 2 * SUM == 134


def held(times):
    return f"{times * ONCE} rows, €{times * SUM}" if times else "empty"


s = scene(wide=(680, 320), narrow=(340, 340))
s.part("job", "server", at(340, 66, badge=(0, -46)), at(170, 62, badge=(0, -46)), name="the load")
s.part("a", "block", at(150, 210, size=(210, 56), badge=(0, 44)), at(84, 214, size=(150, 56), badge=(0, 44)), name="append")
s.part("r", "block", at(530, 210, size=(210, 56), badge=(0, 44)), at(256, 214, size=(150, 56), badge=(0, 44)), name="replace Monday")
s.part("note", "none", at(340, 278, badge=(0, 26)), at(170, 300, badge=(0, 26)), name="Monday done?")
s.wire("to_a", "job", "a", points=[(300, 66), (150, 66), (150, 174)], narrow={"points": [(136, 62), (84, 62), (84, 178)]})
s.wire("to_r", "job", "r", points=[(380, 66), (530, 66), (530, 174)], narrow={"points": [(204, 62), (256, 62), (256, 178)]})


def show(say, a, r, note, **drawn):
    step(say, s.draw(values={"a": held(a), "r": held(r)}, badges={"note": note} | drawn.pop("badges", {}),
                     filled={"a": int(a > 0), "r": int(r > 0)}, **drawn))


ROWS = [go("to_a", tag=f"{ONCE} rows"), go("to_r", tag=f"{ONCE} rows")]
show("Take a Monday with only three sales, €67. The load appends them once, and once replaces Monday.", 0, 0, "no")
show("The rows arrive. Then the script **stops**, before it can note that Monday is done.", 1, 1, ("no", "bad"), moves=ROWS, bad="job", badges={"job": ("stopped", "bad")})
show("Nothing says Monday was loaded, so it **runs again**, with the same three sales.", 1, 1, "no", now="job")
show(
    "**Append** added them a second time: €134. **Replace** wrote Monday over: still €67.",
    2, 1, ("yes", "done"), moves=ROWS, badges={"a": ("doubled", "bad"), "r": ("right", "done")},
)
