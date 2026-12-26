"""The shop sends an order to the log, the reply is lost, it sends again, and the log still has it once."""

from visuals import at, go, scene, step

s = scene(wide=(680, 200), narrow=(340, 330))
s.part("shop", "server", at(70, 56, badge=(0, -44)), at(170, 40, 0.9, beside=True, badge=(116, 0)), name="Shop")
s.part("log", "none", at(360, 170), at(62, 156), name="topic orders")
ORDERS = ["6001", "6002"]
for i in range(3):
    s.part(f"o{i}", "block", at(214 + i * 146, 126, size=(132, 56)), at(60 + i * 110, 214, size=(104, 56)), name=f"offset {20 + i}")
s.wire("send", "shop", "o1", points=[(104, 40), (360, 40), (360, 92)], narrow={"points": [(154, 74), (154, 180)]})
s.wire("reply", "o1", "shop", points=[(342, 92), (342, 72), (104, 72)], narrow={"points": [(188, 180), (188, 74)]})


def show(say, held, on=(), bad=(), **drawn):
    values = {f"o{i}": f"order {ORDERS[i]}" if i < held else "empty" for i in range(3)}
    filled = {f"o{i}": 1 for i in range(held)}
    step(say, s.draw(values=values, filled=filled, now=list(on), bad=list(bad), hidden=sorted({"send", "reply"} - set(on) - set(bad)), **drawn))


show("The shop's **producer** sends order 6002. It numbers its messages, and this one is number 1.", 1, ["send"], moves=[go("send", tag="6002, no. 1", ms=1500)])
show("The broker writes it at offset 21. Its reply is **lost** on the way back.", 2, bad=["reply"], moves=[go("reply", tag="got it", ms=1100)])
show("The producer can't tell whether 6002 arrived, so it **sends it again**, still as number 1.", 2, ["send"], moves=[go("send", tag="6002, no. 1", ms=1500)], badges={"shop": "no reply"})
show("The broker already has number 1 from this producer. It writes **nothing** and replies.", 2, ["reply"], moves=[go("reply", tag="got it", ms=1500)])
assert ORDERS.count("6002") == 1
show("Order 6002 is in the log **once**, at offset 21. Offset 22 is still free.", 2, badges={"shop": ("sent", "done")})
