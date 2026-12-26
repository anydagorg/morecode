"""Jonas buys seat B14: hold it, block the money, sell the seat, take the money."""

from visuals import at, go, scene, step

START, HOLD, PAID = 10 * 60 + 14, 10, 10 * 60 + 17


def clock(minutes):
    return f"{minutes // 60}:{minutes % 60:02}"


until = clock(START + HOLD)
assert until == "10:24" and START < PAID < START + HOLD

s = scene(wide=(680, 280), narrow=(340, 392))
s.part("jonas", "phone", at(60, 130, badge=(0, -52)), at(60, 76, badge=(0, -52)), name="Jonas")
s.part("api", "server", at(290, 130, badge=(0, -54)), at(270, 76, badge=(0, -52)), name="Server")
s.part("seat", "block", at(560, 56, size=(170, 62)), at(256, 336, size=(140, 62)), name="Seat B14")
s.part("pay", "block", at(560, 216, size=(170, 62)), at(84, 336, size=(140, 62)), name="Payment service")
s.wire("ask", "jonas", "api", narrow={})
s.wire("row", "api", "seat", points=[(324, 120), (400, 120), (400, 56), (467, 56)], narrow={"points": [(284, 134), (284, 297)]})
s.wire("take", "api", "pay", points=[(324, 140), (400, 140), (400, 200), (467, 200)], narrow={"points": [(256, 134), (256, 216), (108, 216), (108, 297)]})
s.wire("card", "jonas", "pay", points=[(60, 188), (60, 232), (467, 232)], narrow={"points": [(60, 134), (60, 297)]})

free = {"seat": "free", "pay": "nothing yet"}
held = {"seat": (f"held to {until}", "now"), "pay": "nothing yet"}
step(f"At {clock(START)} Jonas taps **seat B14** on the map.", s.draw(now="ask", values=free, moves=[go("ask", tag="B14", ms=1400)]))
step(
    "The server **holds** it: his name, and an end time ten minutes away.",
    s.draw(now="row", values=held, filled={"seat": 1}, badges={"jonas": f"until {until}"}, moves=[go("row", tag="hold for Jonas", ms=1600)]),
)
blocked = {"seat": f"held to {until}", "pay": ("€45 blocked", "now")}
step(
    "He types in his card. The payment service **blocks €45** and takes nothing yet.",
    s.draw(now="card", values=blocked, badges={"jonas": f"until {until}"}, moves=[go("card", tag="card", ms=1800)]),
)
step(
    f"{clock(PAID)}. Is the hold still his? Yes, so the seat becomes **sold**, in one step.",
    s.draw(now=["ask", "row"], values={"seat": ("sold to Jonas", "now"), "pay": "€45 blocked"}, filled={"seat": 1}, badges={"api": "still his"}, moves=[go("ask", "row", tag="pay for B14", ms=2200)]),
)
step(
    "Only now does the server **take the money**.",
    s.draw(now="take", values={"seat": "sold to Jonas", "pay": ("€45 taken", "now")}, moves=[go("take", tag="take €45", ms=1600)]),
)
step(
    "Jonas has his ticket. **Hold, block the money, sell, take the money.**",
    s.draw(now="ask", back="ask", values={"seat": "sold to Jonas", "pay": "€45 taken"}, badges={"jonas": ("ticket B14", "done")}, moves=[go("-ask", tag="ticket")]),
)
