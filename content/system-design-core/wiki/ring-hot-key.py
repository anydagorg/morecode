"""One key that everybody reads: on one node, and copied to three."""

from visuals import at, column, scene, still

one = scene(wide=(300, 260), narrow=None)
one.part("fans", "person", at(150, 40), name=None)
one.part("n1", "server", at(56, 180), name="node 1")
one.part("n2", "server", at(150, 180, badge=(0, -44)), name="node 2")
one.part("n3", "server", at(244, 180), name="node 3")
one.wire("all", "fans", "n2", width=26, points=[(150, 90), (150, 130)])

many = scene(wide=(300, 260), narrow=None)
many.part("fans", "person", at(150, 40))
for n, x in ((1, 56), (2, 150), (3, 244)):
    many.part(f"n{n}", "server", at(x, 180), name=f"node {n}", caches=True)
many.wire("a", "fans", "n1", width=9, leave="left", enter="top")
many.wire("b", "fans", "n2", width=9)
many.wire("c", "fans", "n3", width=9, leave="right", enter="top")

still(
    "A big concert gets 100 times the reads of any other event. The ring spreads **keys** evenly, and this is one key.",
    column(one.draw(now="all", bad="n2"), title="One key, one node", note="All its reads land on node 2, however even the ring is."),
    column(many.draw(done=["a", "b", "c"]), title="The hot key copied", note="Three nodes hold a copy, and each takes a third of the reads."),
)
