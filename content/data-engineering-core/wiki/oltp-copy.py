"""A read copy of the shop's database: what it takes off the shop, and what it can't answer."""

from visuals import at, column, records, scene, still

s = scene(wide=(320, 244))
s.part("shop", "database", at(48, 44), name="Shop")
s.part("copy", "database", at(262, 44), name="Read copy")
s.part("boss", "person", at(262, 186), name="Finance")
s.wire("follow", "shop", "copy", label="changes", points=[(84, 44), (226, 44)], label_at=(124, 34))
s.wire("report", "boss", "copy", label="reads", points=[(262, 148), (262, 108)], label_at=(212, 132))

still(
    "A read copy takes reports off the shop, but holds only what the shop's database holds.",
    column(
        s.draw(now=["copy", "report"]),
        title="What it is",
        note="A second server that gets every change and answers reads.",
    ),
    column(
        records(
            ["a report needs", "on the copy"],
            [["today's orders", "yes"], ["sums over years", "slow"], ["courier's dates", "no"], ["old addresses", "no"]],
            done=0, open=1, bad=[2, 3],
        ),
        title="What it can do",
        note="The same tables and the same layout as the shop's.",
    ),
)
