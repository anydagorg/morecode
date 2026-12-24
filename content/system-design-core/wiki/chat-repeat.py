"""The answer to a message is lost, so the app sends it again, with the same id."""

from visuals import at, go, scene, step

s = scene(wide=(680, 176), narrow=(340, 330))
s.part("farah", "phone", at(80, 86, badge=(0, -54)), at(70, 74, badge=(0, -50)), name="Farah")
s.part("api", "server", at(340, 86, badge=(0, -54)), at(264, 74, badge=(0, -54)), name="Server")
s.part("store", "database", at(590, 86, value=(0, 72), badge=(0, -54)), at(264, 238, value=(0, 72), badge=(-116, 0)), name="Messages")
s.wire("up", "farah", "api")
s.wire("save", "api", "store")

stored = {}


def save(id):
    """The number of a message: a new one, or the one it got the first time."""
    return stored.setdefault(id, 57 + len(stored))


step(
    "Farah's app gives each message its **own id** before it sends it.",
    s.draw(now="up", values={"store": "last: 56"}, moves=[go("up", tag="id f81")]),
)
first = save("f81")
step(
    f"The server stores `f81` as message {first}.",
    s.draw(now="save", values={"store": (f"f81 is {first}", "now")}, moves=[go("save", tag="id f81")]),
)
step(
    "Her train enters a tunnel, and the answer is lost. **Was it stored or not?**",
    s.draw(bad="up", back="up", values={"store": f"f81 is {first}"}, badges={"farah": ("no answer", "bad")}),
)
step(
    "The app can't know, so it sends the message again, with the **same id**.",
    s.draw(now="up", values={"store": f"f81 is {first}"}, badges={"farah": "again"}, moves=[go("up", tag="id f81")]),
)
again = save("f81")
assert again == first and len(stored) == 1
step(
    f"The database already has `f81`, so nothing is added. It is still {again}.",
    s.draw(now="save", values={"store": f"f81 is {again}"}, badges={"store": ("no second row", "done"), "farah": "again"}, moves=[go("save", tag="id f81", round=True, ms=2000)]),
)
step(
    "**Send until you get an answer.** With an id, a repeat does no harm.",
    s.draw(now="up", back="up", values={"store": f"f81 is {again}"}, badges={"farah": ("sent", "done")}, moves=[go("-up", tag=f"sent, {again}")]),
)
