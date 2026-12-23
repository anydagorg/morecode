"""The same cut link with a seat and with a profile: one does damage, the other is only late."""

from visuals import at, column, scene, still


def cut(title, note, usa, europe, badge, bad):
    s = scene(wide=(300, 262))
    s.part("a", "person", at(62, 30, 0.8), name="User A")
    s.part("b", "person", at(238, 30, 0.8), name="User B")
    s.part("usa", "server", at(62, 156, 0.86, value=(0, 68)), name="USA")
    s.part("europe", "server", at(238, 156, 0.86, value=(0, 68)), name="Europe")
    s.part("what", "none", at(150, 180, badge=(0, -46)), name="link cut")
    s.wire("one", "a", "usa", leave="bottom", enter="top")
    s.wire("two", "b", "europe", leave="bottom", enter="top")
    s.wire("link", "usa", "europe", plain=True)
    return column(
        s.draw(
            now=["one", "two"],
            bad=["link"],
            values={"usa": usa, "europe": (europe, "bad") if bad else europe},
            badges={"what": badge},
        ),
        title=title,
        note=note,
    )


still(
    "Ask what a few minutes of disagreement would cost.",
    cut(
        "A seat: real damage",
        "Both booked seat 6A. Choose consistency.",
        "6A: User A",
        "6A: User B",
        ("sold twice", "bad"),
        True,
    ),
    cut(
        "A profile: a short delay",
        "User B sees an old picture. Choose availability.",
        "new.jpg",
        "old.jpg",
        "just late",
        False,
    ),
)
