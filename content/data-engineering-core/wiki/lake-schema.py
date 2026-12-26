"""A quantity written as a word: a warehouse refuses it at the load, a lake's readers find it later."""

from visuals import at, go, scene, step

ROW = {"order": 4502, "product": "pad", "quantity": "two"}
PADS, PRICE = 2, 3
assert not ROW["quantity"].isdigit() and PADS * PRICE == 6

s = scene(wide=(680, 290), narrow=(340, 440))
s.part("shop", "file", at(80, 140), at(170, 40), name="order 4502", note="quantity: two")
s.part("wh", "database", at(330, 60, badge=(70, -20)), at(70, 210, badge=(56, -38)), name="Warehouse", note="a number")
s.part("lake", "file", at(330, 214, badge=(66, -22)), at(270, 210, badge=(-56, -38)), name="Lake", note="any file")
s.part("report", "browser", at(590, 214, badge=(0, -44)), at(270, 364, badge=(-78, -10)), name="Report", note="on Friday")
s.wire("towh", "shop", "wh", points=[(136, 130), (210, 130), (210, 60), (290, 60)], narrow={"points": [(110, 50), (70, 50), (70, 164)]})
s.wire("tolake", "shop", "lake", points=[(136, 150), (210, 150), (210, 214), (298, 214)], narrow={"points": [(230, 50), (270, 50), (270, 164)]})
s.wire("read", "lake", "report", points=[(392, 214), (548, 214)], narrow={"points": [(270, 282), (270, 328)]})


def show(say, on, **drawn):
    step(say, s.draw(hidden=[w for w in ("towh", "tolake", "read") if w not in on], **drawn))


show("The shop sends Monday's order 4502, 2 pads. Its `quantity` says `two`, not `2`.", [], now="shop")
show(
    "The **warehouse** table wants a whole number in `quantity`. The load is **refused** that night.",
    ["towh"], bad=["towh", "wh"], badges={"wh": ("refused", "bad")}, moves=[go("towh", tag="two")],
)
show(
    "The **lake** takes the file as it is. Nothing looks inside, so nothing complains.",
    ["tolake"], now="tolake", badges={"lake": "stored"}, moves=[go("tolake", tag="two")],
)
show(
    "On Friday a report reads the file and expects a number. **Only now** does `two` turn up.",
    ["read"], bad=["read"], badges={"report": ("two?", "bad")}, moves=[go("read", tag="two")],
)
show(
    "**On write**, a bad row stops at the door. **On read**, it gets in, and every reader meets it.",
    ["towh", "tolake", "read"], badges={"wh": "on write", "lake": "on read"},
)
