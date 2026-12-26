"""Theo's connection breaks at comment 88 and comes back after 90."""

from visuals import at, go, scene, step

SEEN, LAST = 88, 90
missed = list(range(SEEN + 1, LAST + 1))
assert missed == [89, 90]

s = scene(wide=(680, 290), narrow=(340, 330))
s.part("theo", "phone", at(90, 52, value=(0, 72)), at(56, 46, value=(0, 72)), name="Theo")
s.part("ruth", "phone", at(90, 194, value=(0, 72)), at(56, 226, value=(0, 72)), name="Ruth")
s.part("live", "server", at(370, 122), at(186, 136), name="Live server")
s.part("kept", "table", at(590, 122, value=(0, 88)), at(290, 136, value=(0, 88)), name="Kept", note="in memory")
s.wire("a", "live", "theo", points=[(336, 112), (240, 112), (240, 52), (116, 52)], narrow={"points": [(152, 126), (118, 126), (118, 46), (82, 46)]})
s.wire("b", "live", "ruth", points=[(336, 132), (240, 132), (240, 194), (116, 194)], narrow={"points": [(152, 146), (118, 146), (118, 226), (82, 226)]})
s.wire("keep", "live", "kept", plain=True, narrow={})


def holds(theo, last, now=None):
    values = {"theo": f"has {theo}", "ruth": f"has {last}", "kept": f"up to {last}"}
    return {id: (text, "now") if id == now else text for id, text in values.items()}


step(
    "Each comment comes **with its number**. Theo's phone remembers the last one.",
    s.draw(now=["a", "b"], values=holds(SEEN, SEEN, "theo"), moves=[go("a", tag=str(SEEN)), go("b", tag=str(SEEN))]),
)
step(
    "Theo's train enters a tunnel. Comments **89 and 90** reach only the others.",
    s.draw(now="b", bad="a", values=holds(SEEN, LAST) | {"theo": ("offline", "bad")}, moves=[go("b", tag="89, 90")]),
)
step(
    f"The phone connects again by itself, and says what it has: **{SEEN}**.",
    s.draw(now="a", back="a", values=holds(SEEN, LAST, "theo"), moves=[go("-a", tag=f"after {SEEN}")]),
)
step(
    "The server keeps the latest comments, so it sends **89 and 90** first.",
    s.draw(now=["a", "keep"], values=holds(LAST, LAST, "theo"), moves=[go("a", tag="89, 90")]),
)
step(
    f"Then the stream goes on with {LAST + 1}. **Nothing missed, nothing twice.**",
    s.draw(now=["a", "b"], values=holds(LAST + 1, LAST + 1) | {"theo": (f"has {LAST + 1}", "done")}, moves=[go("a", tag="91"), go("b", tag="91")]),
)
