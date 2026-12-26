"""The shop's own check stops a rename before it is merged."""

from visuals import at, go, scene, step

PROMISED, PROPOSED = {"order_id", "total"}, {"order_id", "goods_total"}
assert PROMISED - PROPOSED == {"total"}

s = scene(wide=(680, 320), narrow=(340, 470))
s.part("dev", "person", at(60, 62), at(62, 44), name="Developer")
s.part("change", "block", at(240, 62, size=(170, 66), badge=(0, -44)), at(238, 44, size=(170, 66)), name="change")
s.part("check", "shield", at(440, 62, badge=(0, -46)), at(238, 178, badge=(64, -34)), name="Check")
s.part("contract", "file", at(440, 226, value=(0, 74)), at(62, 178, value=(0, 74)), name="Contract")
s.part("orders", "database", at(610, 62, value=(0, 76)), at(238, 334, value=(0, 76)), name="orders")
s.part("report", "browser", at(610, 226, value=(0, 74)), at(62, 334, value=(0, 74)), name="Report")
s.wire("propose", "dev", "change", points=[(92, 62), (153, 62)], narrow={"points": [(94, 44), (151, 44)]})
s.wire("test", "change", "check", points=[(327, 62), (404, 62)], narrow={"points": [(238, 79), (238, 140)]})
s.wire("against", "contract", "check", points=[(440, 192), (440, 132)], narrow={"points": [(94, 178), (200, 178)]})
s.wire("merge", "check", "orders", points=[(478, 62), (572, 62)], narrow={"points": [(238, 246), (238, 296)]})
s.wire("read", "orders", "report", points=[(570, 80), (520, 80), (520, 226), (572, 226)], narrow={"points": [(200, 334), (100, 334)]})


def show(say, change, hidden, column, report, **drawn):
    values = {"change": change, "contract": "lists total", "orders": f"has {column}", "report": report}
    step(say, s.draw(values=values, hidden=hidden, **drawn))


fails = {"check": ("fails", "bad")}
show("A **contract**, a file in the shop's repository, lists `total` and says who reads it.", "none yet", ["propose", "test", "merge"], "total", "correct", now=["contract"])
show("A developer proposes a change that renames `total` to `goods_total`.", "renames total", ["merge"], "total", "correct", now=["propose", "change"], moves=[go("propose", tag="rename")])
show("Before it can be merged, a **check** compares it with the contract. `total` is gone, so it fails.", "renames total", ["merge"], "total", "correct", badges=fails, bad=["test", "check"], moves=[go("test", tag="no total")])
show("Nothing has shipped. The shop still has `total`, and tonight's report is right.", "stopped", [], "total", "correct", badges=fails, bad=["merge", "check"], done="report", now="read")
show("The developer now knows whom to ask, and the two teams change the column **in steps**.", "talk first", ["merge"], "total", "correct", done=["contract"])
