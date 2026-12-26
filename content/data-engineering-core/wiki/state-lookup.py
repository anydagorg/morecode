"""Orders get the customer's country from a copy of the customer table that CDC keeps fresh."""

from visuals import at, go, scene, step

ALL, EACH = 2_000_000, 200  # customers, and an assumed number of bytes for a row of the copy
assert ALL * EACH == 400_000_000

s = scene(wide=(680, 340), narrow=(340, 470))
s.part("db", "database", at(90, 54, value=(110, 0)), at(70, 44, value=(0, 70)), name="Shop database")
s.part("orders", "queue", at(90, 190), at(270, 44), name="orders")
s.part("job", "server", at(340, 190, 0.9, beside=True), at(170, 164, 0.9, beside=True), name="Job")
s.part("copy", "none", at(340, 250), at(170, 238), name="the job's copy")
s.part("ana", "block", at(264, 298, size=(140, 56)), at(90, 288, size=(140, 56)), name="Ana")
s.part("mia", "block", at(416, 298, size=(140, 56)), at(250, 288, size=(140, 56)), name="Mia")
s.part("out1", "block", at(590, 130, size=(150, 56), badge=(0, -46)), at(90, 394, size=(140, 56), badge=(0, 44)), name="order 6101")
s.part("out2", "block", at(590, 240, size=(150, 56)), at(250, 394, size=(140, 56)), name="order 6102")
s.wire("cdc", "db", "job", points=[(90, 110), (90, 128), (320, 128), (320, 156)], label="CDC", label_at=(176, 119), narrow={"points": [(70, 130), (70, 144), (132, 144)], "label_at": (40, 164)})
s.wire("in", "orders", "job", points=[(136, 190), (306, 190)], narrow={"points": [(270, 106), (270, 164), (228, 164)]})
s.wire("w1", "job", "out1", points=[(400, 180), (460, 180), (460, 130), (511, 130)], narrow={"points": [(150, 196), (150, 210), (8, 210), (8, 394), (16, 394)]})
s.wire("w2", "job", "out2", points=[(400, 200), (460, 200), (460, 240), (511, 240)], narrow={"points": [(190, 196), (190, 210), (332, 210), (332, 394), (324, 394)]})
WIRES = {"cdc", "in", "w1", "w2"}


def show(say, mia, one, two, shop=None, on=(), **drawn):
    values = {"db": f"Mia: {shop or mia}", "ana": "Germany", "mia": mia, "out1": one or "not yet", "out2": two or "not yet"}
    filled = {"ana": 1, "mia": 1} | ({"out1": 1} if one else {}) | ({"out2": 1} if two else {})
    step(say, s.draw(values=values, filled=filled, now=list(on), hidden=sorted(WIRES - set(on)), **drawn))


show("Each order needs the customer's country. The job holds **its own copy** of the customers.", "France", None, None)
show("Order 6101 is Mia's. The job reads France from its copy, with no call to the database.", "France", "France", None, on=["in", "w1"], moves=[go("in", tag="6101", ms=1100), go("w1", tag="France", ms=1500)])
show("Mia moves to Spain. CDC sends the change from the database, and the job **updates its copy**.", "Spain", "France", None, on=["cdc"], moves=[go("cdc", tag="Mia: Spain", ms=1400)])
show("Mia's next order, 6102, gets **Spain**.", "Spain", "France", "Spain", on=["in", "w2"], moves=[go("in", tag="6102", ms=1100), go("w2", tag="Spain", ms=1500)])
show("6101 stays at France: a later change does not rewrite a result that is already out.", "Spain", "France", "Spain", badges={"out1": ("unchanged", "done")})
