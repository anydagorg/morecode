"""The two ways a filter could be wrong: the one that happens and the one that can't."""

from visuals import at, column, scene, still

LEFT, RATE = 1_900, 0.01
assert round(LEFT * RATE) == 19


def way(title, note, name, truth, says, badge, shown):
    s = scene(wide=(316, 172))
    s.part("who", "person", at(44, 44, value=(0, 72)), name=name)
    s.part("filter", "block", at(160, 44, size=(104, 60)), name="Filter")
    s.part("maya", "phone", at(282, 44, badge=(-122, 104)), name="Maya")
    s.wire("ask", "who", "filter")
    s.wire("show", "filter", "maya")
    return column(
        s.draw(
            now="ask", bad="show" if shown else None, hidden=() if shown else "show",
            values={"who": truth, "filter": f"says {says}"}, badges={"maya": badge},
        ),
        title=title, note=note,
    )


still(
    "A filter can be wrong in one direction only, and we chose which one.",
    way("New, but it says seen", "Up to 1 person in 100. Maya misses 19 of 1,900 and never notices.", "Lucas", "is new", "seen", ("harmless", "done"), False),
    way("Seen, but it says new", "Hugo would come back after a no. His switches stay on, so it can't.", "Hugo", "was seen", "new", ("never happens", "done"), True),
)
