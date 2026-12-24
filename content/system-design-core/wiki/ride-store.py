"""Three places for the positions: a database, a database in batches, or memory."""

from visuals import at, column, scene, still

DRIVERS, EVERY, BATCH, SPEED = 2_000_000, 4, 30, 40
direct, batched = DRIVERS // EVERY, DRIVERS / BATCH
assert direct == 500_000 and round(batched, -3) == 67_000
off = SPEED * 1000 / 3600 * BATCH
assert 330 <= off <= 334


def place(title, note, icon, name, writes, badge, **marks):
    s = scene(wide=(210, 276))
    s.part("cars", "phone", at(105, 32, 0.9), name="2M drivers")
    s.part("store", icon, at(105, 146, value=(0, 72), badge=(0, 112)), name=name)
    s.wire("w", "cars", "store", points=[(105, 84), (105, 106)])
    return column(s.draw(values={"store": writes}, badges={"store": badge}, **marks), title=title, note=note)


still(
    "Three places for the positions, and what each one has to write.",
    place("Every one in a database", "Saved for good, and useless 4 seconds later.", "database", "Database", "500,000 a second", ("costs too much", "bad")),
    place("In batches of 30 s", "Fewer writes, but at 40 km/h a car is 330 m further on by then.", "database", "Database", "67,000 a second", ("too old", "bad")),
    place("In memory", "The new one replaces the old one. After a crash the phones fill it again.", "cache", "Memory store", "500,000 a second", ("our pick", "done"), now="w", filled={"store": 3}),
)
