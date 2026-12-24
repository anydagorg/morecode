"""Ines's payment is approved one minute after her hold ended."""

from visuals import at, go, scene, step

ENDS, APPROVED = 10 * 60 + 14, 10 * 60 + 15
assert APPROVED - ENDS == 1

s = scene(wide=(680, 280), narrow=(340, 412))
s.part("ines", "phone", at(60, 60, badge=(86, 46)), at(60, 66, badge=(0, -50)), name="Ines")
s.part("jonas", "phone", at(60, 200, badge=(92, 22)), at(280, 66, badge=(0, -50)), name="Jonas")
s.part("api", "server", at(320, 130, badge=(0, -54)), at(170, 172, badge=(98, 0)), name="Server")
s.part("pay", "block", at(570, 56, size=(170, 62)), at(84, 344, size=(144, 62), badge=(0, 50)), name="Payment service")
s.part("seat", "block", at(570, 208, size=(170, 62)), at(256, 344, size=(144, 62), badge=(0, 50)), name="Seat B14")
s.wire("ines_api", "ines", "api", points=[(86, 74), (222, 74), (222, 120), (286, 120)], narrow={"points": [(86, 66), (156, 66), (156, 132)]})
s.wire("jonas_api", "jonas", "api", points=[(86, 200), (222, 200), (222, 140), (286, 140)], narrow={"points": [(254, 66), (184, 66), (184, 132)]})
s.wire("money", "api", "pay", points=[(354, 120), (420, 120), (420, 72), (477, 72)], narrow={"points": [(156, 230), (156, 270), (112, 270), (112, 305)]})
s.wire("card", "ines", "pay", points=[(86, 42), (477, 42)], narrow={"points": [(60, 124), (60, 305)]})
s.wire("row", "api", "seat", points=[(354, 140), (420, 140), (420, 208), (477, 208)], narrow={"points": [(184, 230), (184, 270), (256, 270), (256, 305)]})

hers, his = "Ines, to 10:14", "Jonas, to 10:24"
step(
    "10:13. Ines pays at last. Her bank wants her to **approve it in its app**.",
    s.draw(now="card", values={"seat": hers, "pay": "asks the bank"}, moves=[go("card", tag="pay €45", ms=2000)]),
)
step(
    "10:14. Her ten minutes are over. Jonas taps `B14` and **gets the hold**.",
    s.draw(now=["jonas_api", "row"], filled={"seat": 1}, values={"seat": (his, "now"), "pay": "asks the bank"}, moves=[go("jonas_api", "row", tag="hold B14", ms=2200)]),
)
step(
    "10:15. The bank says yes. **€45 is blocked** on Ines's card, one minute late.",
    s.draw(now="money", back="money", values={"seat": his, "pay": ("€45 blocked", "now")}, badges={"api": "approved"}, moves=[go("-money", tag="approved", ms=1600)]),
)
seat = "Jonas"
assert seat != "Ines"
step(
    "Before it sells, the server checks the hold. **The seat is now Jonas's.**",
    s.draw(bad="row", values={"seat": his, "pay": "€45 blocked"}, badges={"api": ("too late", "bad")}, moves=[go("row", tag="sell to Ines?", round=True, ms=2200)]),
)
step(
    "So it lets her €45 go. **Check the hold when you sell, and take money last.**",
    s.draw(now=["money", "ines_api"], back="ines_api", values={"seat": his, "pay": ("nothing taken", "now")}, badges={"ines": "not charged"}, moves=[go("money", tag="release €45", ms=1600), go("-ines_api", tag="sorry")]),
)
