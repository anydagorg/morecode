"""Four levels of consistency, each with the same post and the comment on it."""

from visuals import at, go, scene, step

s = scene(wide=(680, 256), narrow=(340, 440))
s.part("a", "person", (66, 44), at(44, 36, 0.86), name="User A")
s.part("usa", "database", (246, 44), at(44, 148, 0.86), name="USA")
s.part("europe", "database", (434, 44), at(44, 260, 0.86), name="Europe")
s.part("c", "person", (614, 44), at(44, 372, 0.86), name="User C")
s.part("b", "person", at(246, 180), at(264, 148, 0.86), name="User B")
s.part("level", "none", at(434, 180, value=(0, 28)), at(220, 246, value=(0, 28)), name="level")
for who, x, y in (("a", 66, 36), ("c", 614, 372)):
    s.part(
        f"{who}post",
        "block",
        at(x, 148, size=(112, 60), badge=(-106, 0)),
        at(156, y, size=(96, 60), badge=(0, -44)),
        name="post",
    )
    s.part(
        f"{who}comment",
        "block",
        at(x, 216, size=(112, 60)),
        at(266, y, size=(96, 60)),
        name="comment",
    )
s.wire("post", "a", "usa")
s.wire(
    "comment", "b", "usa", leave="top", enter="bottom", narrow={"leave": "left", "enter": "right"}
)
s.wire("link", "usa", "europe")
s.wire("read", "europe", "c")


both = ("post", "comment")


def seen(level, a=(), c=()):
    """What User A and User C see under this level."""
    there = {f"a{what}" for what in a} | {f"c{what}" for what in c}
    values = {
        who + what: "seen" if who + what in there else "not yet" for who in "ac" for what in both
    }
    return {"filled": dict.fromkeys(sorted(there), 1), "values": values | {"level": level}}


step(
    "User A posts and User B comments. When do others see it?",
    s.draw(
        now=["post", "comment"],
        **seen("?"),
        moves=[go("post", tag="post"), go("comment", tag="comment")],
    ),
)
step(
    "**Strong**: every read has the latest, for everyone.",
    s.draw(
        now=["link", "read"],
        **seen("strong", a=both, c=both),
        moves=[go("link", "read", tag="both")],
    ),
)
step(
    "**Causal**: it may be late, but the post always comes before its comment.",
    s.draw(
        now=["link", "read"],
        **seen("causal", a=both, c=["post"]),
        moves=[go("link", "read", tag="post")],
    ),
)
step(
    "**Read-your-writes**: User A sees their own post at once. Others may wait.",
    s.draw(
        now="post",
        back="post",
        open=["link", "read"],
        **seen("read-your-writes", a=["post"]),
        moves=[go("-post", tag="post")],
    ),
)
step(
    "**Eventual**: for a while, User C may see a comment without its post.",
    s.draw(
        now=["link", "read"],
        **seen("eventual", a=both, c=["comment"]),
        badges={"cpost": ("missing", "bad")},
        moves=[go("link", "read", tag="comment")],
    ),
)
step(
    "Later all copies agree. **Strong** costs the most, so relax it where you can.",
    s.draw(
        now=["link", "read"],
        **seen("eventual", a=both, c=both),
        moves=[go("link", "read", tag="post")],
    ),
)
