"""One change and two other devices: one is told at once, the other was asleep and asks later."""

from visuals import at, go, scene, step

SEEN, CHANGE = 41, 42
assert CHANGE == SEEN + 1
s = scene(wide=(680, 306), narrow=(340, 454))
s.part("laptop", "browser", at(70, 142, value=(0, 72)), at(170, 40, value=(76, 0)), name="Laptop")
s.part("api", "server", at(310, 142, value=(0, 72)), at(170, 178, value=(96, 0)), name="Server")
s.part("studio", "browser", at(550, 52, value=(78, 0), badge=(0, 72)), at(84, 326, value=(0, 72), badge=(0, 104)), name="Studio PC")
s.part("phone", "phone", at(550, 206, value=(78, 0), badge=(0, 74)), at(264, 326, value=(0, 72), badge=(0, 104)), name="Phone")
s.wire("send", "laptop", "api")
s.wire("one", "api", "studio", shift=-10, bend=420, narrow={"shift": -14, "bend": 262})
s.wire("two", "api", "phone", shift=10, bend=420, narrow={"shift": 14, "bend": 262})


def holds(laptop, server, studio, phone, now=None):
    values = {"laptop": laptop, "api": f"change {server}", "studio": studio, "phone": phone}
    return {id: (text, "now") if id == now else text for id, text in values.items()}


asleep = {"phone": ("offline", "bad")}
step(
    f"Ines has the film on three devices. All of them know changes 1 to {SEEN}.",
    s.draw(open="two", values=holds("v1", SEEN, "v1", "v1"), badges=asleep),
)
step(
    f"The laptop saves a new version. The server writes it down as **change {CHANGE}**.",
    s.draw(now="send", open="two", values=holds("v2", CHANGE, "v1", "v1", "api"), badges=asleep, moves=[go("send", tag="v2 is up")]),
)
step(
    "The studio PC keeps a connection open, so it is **told at once**.",
    s.draw(now="one", open="two", values=holds("v2", CHANGE, "v1", "v1"), badges=asleep, moves=[go("one", tag="news")]),
)
step(
    f"It asks for everything after {SEEN}, then downloads the new version.",
    s.draw(now="one", open="two", values=holds("v2", CHANGE, "v2", "v1", "studio"), badges=asleep, moves=[go("-one", tag=f"after {SEEN}?", round=True, ms=2000)]),
)
step(
    f"The phone wakes up. It missed the news, but asks the same: **after {SEEN}?**",
    s.draw(now="two", values=holds("v2", CHANGE, "v2", "v2", "phone"), moves=[go("-two", tag=f"after {SEEN}?", round=True, ms=2000)]),
)
step(
    "The news makes sync **fast**. The question makes sure **nothing is missed**.",
    s.draw(values=holds("v2", CHANGE, "v2", "v2"), badges={"studio": ("in sync", "done"), "phone": ("in sync", "done")}),
)
