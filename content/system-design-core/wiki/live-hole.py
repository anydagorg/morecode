"""A channel loses comment 89, and the live server notices when 90 comes."""

from visuals import at, go, scene, step

HAS, LOST, NEXT = 88, 89, 90
assert (LOST, NEXT) == (HAS + 1, HAS + 2)
s = scene(wide=(680, 280), narrow=(340, 330))
s.part("ch", "queue", at(90, 72, badge=(0, -38)), at(50, 72, badge=(0, -38)), name="Channel rye")
s.part("live", "server", at(340, 72, value=(0, 72), badge=(0, -52)), at(176, 72, value=(0, 72), badge=(0, -52)), name="Live server")
s.part("out", "phone", at(590, 72, value=(0, 72)), at(292, 72, value=(0, 72)), name="Viewers")
s.part("db", "database", (90, 200), (50, 236), name="Comments")
s.wire("in", "ch", "live", narrow={})
s.wire("send", "live", "out", narrow={})
s.wire("ask", "live", "db", points=[(306, 88), (210, 88), (210, 200), (124, 200)], narrow={"points": [(176, 166), (176, 236), (84, 236)]})


def holds(live, out, mark=None):
    return {"live": (live, mark) if mark else live, "out": f"have {out}"}


step(
    f"The live server has sent {HAS}. The next number has to be **{LOST}**.",
    s.draw(now="send", values=holds(f"up to {HAS}", HAS), moves=[go("in", "send", tag=str(HAS), ms=2000)]),
)
step(
    f"Comment {LOST} gets **lost on the way**. A simple channel won't send it again.",
    s.draw(bad="in", values=holds(f"up to {HAS}", HAS), badges={"ch": (f"{LOST} lost", "bad")}),
)
step(
    f"{NEXT} arrives. After {HAS} that is a hole, so the server **holds {NEXT} back**.",
    s.draw(now="in", bad="live", values=holds(f"{HAS}, ?, {NEXT}", HAS, "bad"), badges={"live": (f"{LOST} missing", "bad")}, moves=[go("in", tag=str(NEXT))]),
)
step(
    f"It reads {LOST} from the database, where each comment is **stored first**.",
    s.draw(now="ask", values=holds(f"{LOST}, {NEXT}", HAS, "now"), moves=[go("ask", tag=f"{LOST}?", round=True, ms=2200)]),
)
step(
    f"It sends {LOST}, then {NEXT}. **A number that is skipped shows the loss.**",
    s.draw(now="send", values=holds(f"{LOST}, {NEXT}", NEXT) | {"out": (f"have {NEXT}", "done")}, moves=[go("send", tag=f"{LOST}, {NEXT}")]),
)
