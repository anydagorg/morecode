"""One app gives both answers: one for each feature."""

from visuals import at, column, scene, still


def app(title, icon, strict, why, loose, fine):
    s = scene(wide=(300, 204))
    s.part("app", icon, (150, 40))
    s.part("strict", "shield", at(72, 126), name="Consistency", note=why)
    s.part("loose", "clock", at(228, 126), name="Availability", note=fine)
    s.wire("a", "app", "strict", label=strict, leave="left", enter="top", label_at=(6, 26))
    s.wire("b", "app", "loose", label=loose, leave="right", enter="top", label_at=(196, 26))
    return column(s.draw(now=["a"]), title=title)


still(
    "Decide for each feature: one app can need both answers.",
    app(
        "Ticketmaster",
        "browser",
        "book seat 6A",
        "never sold twice",
        "browse events",
        "old text is fine",
    ),
    app(
        "Tinder", "phone", "swipe right", "both see the match", "view profile", "old photo is fine"
    ),
)
