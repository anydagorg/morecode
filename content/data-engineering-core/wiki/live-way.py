"""Order 9201 on its way to the screen, with the seconds that each part may take."""

from visuals import at, go, scene, step

BUDGET = {"reader": 2, "job": 1, "api": 2, "screen": 5}
assert sum(BUDGET.values()) == 10
at_second, total = {}, 0
for part, seconds in BUDGET.items():
    total += seconds
    at_second[part] = total
assert at_second == {"reader": 2, "job": 3, "api": 5, "screen": 10}
START = 20 * 3600 + 40 * 60 + 48


def clock(after=0):
    now = START + after
    return f"{now // 3600}:{now % 3600 // 60:02}:{now % 60:02}"


assert clock(10) == "20:40:58"
BEFORE, TOTAL = (12, 300), 40
AFTER = BEFORE[0] + 1, BEFORE[1] + TOTAL
said = lambda pair: f"{pair[0]}, €{pair[1]}"  # noqa: E731

s = scene(wide=(680, 290), narrow=(340, 450))
s.part("shop", "database", at(56, 66), at(56, 60), name="Shop", note="its log")
s.part("reader", "server", at(206, 66), at(170, 60), name="Reader")
s.part("topic", "queue", at(356, 66, badge=(0, -48)), at(284, 60, badge=(0, -46)), name="Topic")
s.part("job", "server", at(560, 66, badge=(0, -48)), at(284, 196, badge=(-76, -20)), name="Stream job", note="known orders")
s.part("live", "block", at(560, 220, size=(200, 70), badge=(0, 50)), at(230, 336, size=(200, 66), badge=(0, 47)), name="live_minutes")
s.part("api", "server", at(336, 216), at(56, 330), name="API")
s.part("screen", "browser", at(186, 216, badge=(0, -48)), at(56, 206, badge=(6, -46)), name="Screen")
s.part("clock", "clock", at(56, 216, value=(0, 40)), at(170, 206, 0.9, value=(0, 40)))
s.wire("follow", "shop", "reader")
s.wire("send", "reader", "topic")
s.wire("take", "topic", "job", narrow={"points": [(284, 124), (284, 160)]})
s.wire("write", "job", "live", points=[(560, 146), (560, 183)], narrow={"points": [(284, 278), (284, 301)]})
s.wire("copy", "live", "api", points=[(458, 216), (372, 216)], narrow={"points": [(128, 336), (92, 336)]})
s.wire("ask", "api", "screen", points=[(300, 216), (228, 216)], narrow={"points": [(56, 294), (56, 262)]})
VALUES = {"live": said(BEFORE)}


def show(say, after, **drawn):
    step(say, s.draw(values=VALUES | {"clock": clock(after)}, **drawn))


show("**Order 9201**, from Germany, for €40 of goods. The shop's database writes it into its log.", 0, now="shop")
show("The reader sends it on, **2 seconds** behind at most. The warehouse reads the same topic.", at_second["reader"], now=["follow", "send"], badges={"topic": "9201"}, moves=[go("follow", "send", tag="9201", ms=2000)])
VALUES["live"] = said(AFTER)
show("The job adds the order to Germany's minute, and **writes the new total**: 13 orders, €340.", at_second["job"], now=["take", "write"], badges={"live": ("20:40, Germany", "done")}, moves=[go("take", "write", tag="9201", ms=2000)])
show("The API keeps one answer for all screens, **2 seconds** old at most.", at_second["api"], now="copy", moves=[go("copy", tag="13, €340")])
show("Each screen asks every **5 seconds**. In the worst case the order shows after 10.", at_second["screen"], now="ask", badges={"screen": ("10 s", "done")}, moves=[go("ask", tag="13, €340")])
