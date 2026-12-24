"""12,000 old submissions run again at 19:50, in the contest's line and in a line of their own."""

from visuals import at, column, scene, still

BOXES, RUN, AGAIN, MACHINE, RUSH = 360, 3, 12_000, 15, 100
assert AGAIN / (BOXES / RUN) == 100
assert (BOXES - MACHINE) / RUN == 115 and 115 > RUSH
assert AGAIN / (MACHINE / RUN) == 40 * 60
assert BOXES / MACHINE == 24


def lines(title, note, rows, badge, mark):
    """Each row is a queue: its name, how many are ahead in it, and the boxes that serve it."""
    s = scene(wide=(320, 356))
    s.part("mira", "browser", at(48, 40, 0.8, beside=True, badge=(210, 0)), name="Mira")
    values = {}
    for i, (name, ahead, boxes) in enumerate(rows):
        y = (134 if len(rows) == 2 else 196) + i * 128
        s.part(f"q{i}", "queue", at(84, y, value=(0, 72)), name=name)
        s.part(f"b{i}", "block", at(258, y, size=(104, 60)), name="Boxes")
        s.wire(f"g{i}", f"q{i}", f"b{i}", points=[(130, y), (196, y)])
        values |= {f"q{i}": ahead, f"b{i}": boxes}
    s.wire("in", "mira", "q0", points=[(48, 68), (48, 90), (84, 90), (84, 108 if len(rows) == 2 else 170)])
    return column(s.draw(values=values, badges={"mira": badge}, **{mark: "in"}), title=title, note=note)


still(
    "At 19:50 someone runs 12,000 old submissions again. Mira submits right after.",
    lines("One queue", "All runs are equal, so the contest waits behind old work.", [("Everything", "12,000 ahead", f"{BOXES}")], ("waits 100 s", "bad"), "bad"),
    lines("Two queues", "Old work gets one machine. It takes 40 minutes, and harms nobody.", [("Contest", "0 ahead", f"{BOXES - MACHINE}"), ("Everything else", "12,000 ahead", f"{MACHINE}")], ("starts now", "done"), "now"),
)
