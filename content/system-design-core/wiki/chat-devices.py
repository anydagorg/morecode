"""One inbox and two devices, each with a bookmark: the last line it has."""

from visuals import array, step

FIRST, LAST = 313, 320
lines = list(range(FIRST, LAST + 1))
before = [*lines[:-1], "…"]
at = lines.index
slept, awake = at(313), at(319)
missed = lines[slept + 1 :]
assert len(missed) == 7 and missed[0] == 314

step(
    "Jonas's inbox. His phone has the lines up to 319. His laptop was closed at 313.",
    array(before, phone=awake, laptop=slept),
)
step(
    '"Platform 7" becomes line 320. It is written **once**, not once for each device.',
    array(lines, now=at(LAST), phone=awake, laptop=slept),
)
step(
    "The phone is online. It gets the line and moves its **bookmark**.",
    array(lines, now=at(LAST), phone=at(LAST), laptop=slept),
)
step(
    "At noon Jonas opens the laptop. It asks for everything **after 313**.",
    array(lines, now=[at(n) for n in missed], phone=at(LAST), laptop=slept),
)
step(
    f"It gets all {len(missed)} lines. Now both devices have them, so the lines **may go**.",
    array(lines, now=at(LAST), phone=at(LAST), laptop=at(LAST)),
)
