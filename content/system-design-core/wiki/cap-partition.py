"""The link between two servers is cut: a read gets an error, or an old name."""

from visuals import at, go, scene, step

s = scene(wide=(680, 176), narrow=(340, 286))
s.part("a", "person", (44, 72), (72, 40), name="User A")
s.part("usa", "server", at(222, 72, value=(0, 78)), at(72, 184, value=(0, 78)), name="USA")
s.part("cut", "none", at(340, 96, badge=(0, -46)), at(170, 208, badge=(0, -46)), name="link")
s.part("europe", "server", at(458, 72, value=(0, 78)), at(268, 184, value=(0, 78)), name="Europe")
s.part("b", "person", at(626, 72, badge=(0, -48)), at(268, 40, badge=(-72, 0)), name="User B")
s.wire("write", "a", "usa")
s.wire("link", "usa", "europe")
s.wire("read", "b", "europe")

# What each server holds, changed only by what reaches it.
name = {"usa": "Sam", "europe": "Sam"}


def write(new, linked):
    name["usa"] = new
    if linked:
        name["europe"] = new


def held(**marks):
    return {who: (value, marks[who]) if who in marks else value for who, value in name.items()}


write("Alex", linked=False)
step(
    "User A changes their name from `Sam` to `Alex`, on the USA server.",
    s.draw(now="write", values=held(), moves=[go("write", tag="Alex")]),
)
write("Alex", linked=True)
step(
    "The change is copied to Europe, so User B reads `Alex` too.",
    s.draw(
        now=["link", "read"],
        back="read",
        values=held(),
        badges={"b": ("Alex", "done")},
        moves=[go("link", "-read", tag="Alex")],
    ),
)
cut = {"cut": ("cut", "bad")}
write("Max", linked=False)
assert name == {"usa": "Max", "europe": "Alex"}
step(
    "The link is **cut**. User A becomes `Max`, and Europe does not hear of it.",
    s.draw(now="write", bad="link", values=held(), badges=cut, moves=[go("write", tag="Max")]),
)
step(
    "User B asks Europe for the name. Is `Alex` still right? It cannot tell.",
    s.draw(now="read", bad="link", values=held(), badges=cut, moves=[go("read", tag="User A?")]),
)
step(
    "Choose **consistency**: User B gets an error.",
    s.draw(
        now="read",
        back="read",
        bad="link",
        values=held(),
        badges=cut | {"b": ("error", "bad")},
        moves=[go("-read", tag="error")],
    ),
)
step(
    f"Choose **availability**: User B gets `{name['europe']}`, an old name but no error.",
    s.draw(
        now="read",
        back="read",
        bad="link",
        values=held(),
        badges=cut | {"b": f"{name['europe']}, old"},
        moves=[go("-read", tag=name["europe"])],
    ),
)
