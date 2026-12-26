"""The shop writes to its database and to a queue. It stops between the two, and an order is lost."""

from visuals import at, go, scene, step

s = scene(wide=(680, 246), narrow=(340, 372))
s.part("shop", "server", at(56, 116, badge=(6, -52)), at(170, 46, badge=(86, 0)), name="Shop")
s.part("db", "block", at(284, 44, size=(180, 60)), at(76, 190, size=(144, 60)), name="Database")
s.part("queue", "block", at(284, 202, size=(180, 60)), at(264, 190, size=(144, 60)), name="Queue")
s.part("copy", "block", at(576, 202, size=(180, 60), badge=(0, -46)), at(264, 320, size=(144, 60), badge=(-144, 0)), name="Warehouse")
s.wire("save", "shop", "db", points=[(88, 104), (136, 104), (136, 44), (190, 44)], narrow={"points": [(162, 104), (162, 130), (76, 130), (76, 156)]})
s.wire("send", "shop", "queue", points=[(88, 128), (136, 128), (136, 202), (190, 202)], narrow={"points": [(178, 104), (178, 130), (264, 130), (264, 156)]})
s.wire("get", "queue", "copy", narrow={})
s.wire("log", "db", "queue", label="the log", points=[(284, 78), (284, 168)], label_at=(296, 126), narrow={"points": [(76, 224), (76, 250), (170, 250), (170, 190), (188, 190)], "label_at": (92, 268)})
held = {"db": [], "queue": [], "copy": []}


def show(say, on=(), hidden=("log",), **drawn):
    values = {id: " and ".join(orders) or "no order yet" for id, orders in held.items()}
    step(say, s.draw(values=values, now=list(on), hidden=list(hidden), **drawn))


held["db"].append("2043")
show("Order 2043 is placed. The shop saves it in its **database**.", ["save"], moves=[go("save", tag="2043")])
held["queue"].append("2043")
held["copy"].append("2043")
show("Then it sends the order to a **queue**, for the warehouse. All is well.", ["send", "get"], moves=[go("send", "get", tag="2043", ms=2200)])
held["db"].append("2044")
show("Order 2044 is saved, and then the shop's server **stops**.", ["save"], bad="shop", badges={"shop": ("stopped", "bad")}, moves=[go("save", tag="2044")])
assert held["db"] != held["copy"]
show("It never sends the order. The warehouse **lacks 2044**, and nothing says so.", bad=["send", "copy"], badges={"shop": ("stopped", "bad"), "copy": ("2044 missing", "bad")})
held["queue"].append("2044")
held["copy"].append("2044")
assert held["db"] == held["queue"] == held["copy"]
show(
    "With CDC the shop writes **once**. What is saved is in the log, and goes on from there.",
    ["log", "get"], hidden=["send"], badges={"copy": ("has both", "done")}, moves=[go("log", "get", tag="2044", ms=2400)],
)
