"""25 orders with a total in cents are set aside, repaired and loaded again."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 11, 16).strftime("%A") == "Monday"
ORDERS, BAD, EACH = 40_000, 25, 25  # euros in an order, on average
GOOD = ORDERS - BAD
assert GOOD == 39_975
SAID, LINES = 2_400, 24  # order 7203
assert SAID / 100 == LINES
assert BAD * EACH * 100 - BAD * EACH == 61_875  # what the wrong totals would add to a day of €1,000,000

s = scene(wide=(680, 290), narrow=(340, 372))
s.part("day", "block", at(94, 62, size=(160, 60)), at(84, 44, size=(152, 60)), name="Monday's orders")
s.part("check", "shield", at(318, 62, badge=(0, -48)), at(262, 44, badge=(-52, -26)), name="Check")
s.part("orders", "block", at(566, 62, size=(190, 60)), at(84, 172, size=(152, 60)), name="orders")
s.part("aside", "block", at(318, 214, size=(200, 60)), at(256, 172, size=(152, 60)), name="orders_set_aside")
s.part("report", "browser", at(566, 194, value=(0, 74)), at(84, 282, value=(0, 74)), name="Report")
s.part("fix", "person", at(94, 200, badge=(0, -46)), at(256, 288, badge=(0, -46)), name="Engineer")
s.wire("in", "day", "check", points=[(181, 62), (282, 62)], narrow={"points": [(166, 44), (228, 44)]})
s.wire("good", "check", "orders", points=[(354, 62), (464, 62)], narrow={"points": [(228, 60), (200, 60), (200, 100), (84, 100), (84, 135)]})
s.wire("bad", "check", "aside", points=[(318, 124), (318, 177)], narrow={"points": [(262, 106), (262, 135)]})
s.wire("read", "orders", "report", points=[(566, 99), (566, 152)], narrow={"points": [(84, 209), (84, 246)]})
s.wire("again", "aside", "check", points=[(388, 177), (388, 84), (354, 84)], narrow={"points": [(318, 135), (318, 64), (298, 64)]})
WIRES = ["in", "good", "bad", "read", "again"]


def show(say, on, day, orders, aside, report, **drawn):
    step(say, s.draw(hidden=[w for w in WIRES if w not in on], values={"day": day, "orders": orders, "aside": aside, "report": report}, **drawn))


OLD = "up to Sunday"
show("Monday 16 November has 40,000 orders. The rule: an order's total is the sum of its lines.", ["in"], f"{ORDERS:,}", OLD, "empty", OLD, now=["in", "check"])
show("**25** break it. Order 7203 says €2,400, and its lines make €24: the total came in **cents**.", ["in"], f"{ORDERS:,}", OLD, "empty", OLD, now="in", bad="check", badges={"check": (f"{BAD} fail", "bad")})
show("The other 39,975 are published. The 25 are kept in a table of their own, each with its **reason**.", ["good", "bad", "read"], "done", f"Monday: {GOOD:,}", f"{BAD} orders", f"{BAD} left out", now=["good", "bad"], filled={"aside": 1, "orders": 1}, moves=[go("good", tag=f"{GOOD:,}"), go("bad", tag=f"{BAD}")])
show("An engineer finds the cause, an old version of the app, and **divides** those totals by 100.", ["read"], "done", f"Monday: {GOOD:,}", f"{BAD} repaired", f"{BAD} left out", now=["fix", "aside"], badges={"fix": "÷ 100"}, filled={"aside": 1, "orders": 1})
show("They go through the **same check** again, and pass. Monday has all its 40,000 orders.", ["again", "good", "read"], "done", f"Monday: {ORDERS:,}", "empty", "all orders in", now=["again", "good"], badges={"check": ("pass", "done")}, filled={"orders": 1}, moves=[go("again", "good", tag=f"{BAD}", ms=2000)])
