"""The three properties of CAP, each on the same two servers."""

from visuals import at, column, scene, still


def servers(title, note, gets, cut=False, europe="Alex"):
    s = scene(wide=(210, 216))
    s.part("usa", "server", at(42, 128, 0.8, value=(0, 62)), name="USA")
    s.part("europe", "server", at(168, 128, 0.8, value=(0, 62), badge=(-63, -28)), name="Europe")
    s.part("reader", "person", at(168, 26, 0.7, badge=(-74, 0)))
    s.wire("link", "usa", "europe", plain=True)
    s.wire("answer", "europe", "reader", leave="top", enter="bottom")
    return column(
        s.draw(
            now="answer",
            bad="link" if cut else None,
            badges={"reader": (gets, "done")} | ({"europe": ("cut", "bad")} if cut else {}),
            values={"usa": "Alex", "europe": europe},
        ),
        title=title,
        note=note,
    )


still(
    "Any link can be cut, so partition tolerance is a must. Then you keep one of the other two.",
    servers("Consistency", "Every server gives the latest value.", "latest"),
    servers(
        "Availability", "Every request gets an answer, even an old one.", "answer", europe="Sam"
    ),
    servers(
        "Partition tolerance", "The system keeps working when the link is cut.", "works", cut=True
    ),
)
