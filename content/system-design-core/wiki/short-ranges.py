"""Two servers share one counter by taking a thousand numbers at a time."""

from visuals import at, go, scene, step

BATCH = 1000
START, NADIA = 1_000_042_000, 1_000_042_137
counter = START


def take():
    """The numbers a server gets: the first one, and the counter moves past them all."""
    global counter
    first, counter = counter, counter + BATCH
    return range(first, counter)


def name(numbers):
    return f"{numbers[0] // BATCH:,},xxx"


s = scene(wide=(680, 304), narrow=(340, 400))
s.part("a", "server", at(130, 62, value=(0, 72), badge=(84, -22)), at(76, 246, value=(0, 72), badge=(0, 104)), name="Server A")
s.part("b", "server", at(130, 212, value=(0, 72)), at(264, 246, value=(0, 72)), name="Server B")
s.part("counter", "database", at(520, 137, value=(0, 72)), at(170, 46, value=(100, 0)), name="Counter")
s.wire("ask_a", "a", "counter", points=[(164, 62), (330, 62), (330, 127), (486, 127)], narrow={"points": [(76, 204), (76, 150), (156, 150), (156, 108)]})
s.wire("ask_b", "b", "counter", points=[(164, 212), (330, 212), (330, 147), (486, 147)], narrow={"points": [(264, 204), (264, 150), (184, 150), (184, 108)]})

step(
    "Two servers make links. Each needs numbers the other doesn't have.",
    s.draw(values={"counter": f"{counter:,}"}),
)
a = take()
step(
    "Server A asks once and gets **1,000 numbers**. The counter jumps past them.",
    s.draw(
        now="ask_a", back="ask_a", values={"a": (name(a), "now"), "counter": f"{counter:,}"},
        moves=[go("-ask_a", tag="1,000 numbers", ms=1800)],
    ),
)
b = take()
assert not set(a) & set(b)
step(
    "Server B asks next, so it gets the thousand **after** those.",
    s.draw(
        now="ask_b", back="ask_b", values={"a": name(a), "b": (name(b), "now"), "counter": f"{counter:,}"},
        moves=[go("-ask_b", tag="1,000 numbers", ms=1800)],
    ),
)
assert NADIA in a
held = {"a": name(a), "b": name(b), "counter": f"{counter:,}"}
step(
    "A makes the next 1,000 links without asking. One of them is Nadia's.",
    s.draw(values=held, badges={"a": ("15G4DT", "done")}),
)
step(
    "A crashes and its last numbers are lost. **A gap is fine, a repeat is not.**",
    s.draw(bad="a", values=held | {"a": (name(a), "bad")}, badges={"a": ("crashed", "bad")}),
)
