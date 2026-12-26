"""Jonas's train goes into the hills. The player picks the size of each segment by what the line gives."""

from visuals import at, go, scene, step

SECONDS = 6
RATE = {"1080p": 5, "720p": 2.5, "360p": 0.5}  # megabits a second
FAST, SLOW = 10, 1


def takes(size, line):
    """Seconds to get one segment."""
    return RATE[size] * SECONDS / line


# What is ready and not played yet: it plays from the moment segment 1 is there.
after_one = SECONDS
after_three = after_one + 2 * SECONDS - 2 * takes("1080p", FAST)
after_four = after_three + SECONDS - takes("360p", SLOW)
after_five = after_four + SECONDS - takes("1080p", FAST)
assert (takes("1080p", FAST), takes("1080p", SLOW), takes("360p", SLOW)) == (3, 30, 3)
assert (after_three, after_four, after_five) == (12, 15, 18)

s = scene(wide=(680, 268), narrow=(340, 292))
s.part("cdn", "cdn", (80, 66), (50, 72), name="CDN")
s.part("line", "none", at(320, 24, value=(0, 26)), at(170, 24, value=(0, 26)), name="The line")
s.part("jonas", "phone", at(560, 66, value=(0, 72)), at(284, 72, value=(0, 72)), name="Jonas")
s.wire("get", "cdn", "jonas", points=[(116, 78), (535, 78)], narrow={"points": [(86, 78), (259, 78)]})
for i in range(5):
    s.part(f"s{i}", "block", at(68 + i * 136, 224, size=(120, 60)), at(34 + i * 68, 246, size=(60, 60)), name=f"0:{i * SECONDS:02}")


def film(*got, now=0, trying=None):
    """The segments that arrived, the last `now` of them just now."""
    values = {f"s{i}": (size, "now") if i >= len(got) - now else size for i, size in enumerate(got)}
    rest = {f"s{i}": "later" for i in range(len(got), 5)}
    if trying:
        rest[f"s{len(got)}"] = (trying, "bad")
    return {"values": values | rest, "filled": {f"s{i}": 1 for i in range(len(got))}}


def draw(shown, line, ready, mark=None, **more):
    values = shown["values"] | {"line": (line, mark) if mark else line, "jonas": ready}
    return s.draw(values=values, filled=shown["filled"], **more)


step(
    "Jonas presses play. Segment 1 comes in **360p**, so the film starts at once.",
    draw(film("360p", now=1), f"{FAST} Mb/s", f"{after_one} s ready", now="get", moves=[go("get", tag="360p")]),
)
step(
    "It came at 10 Mb/s, so the next two can be **1080p**: 3 seconds each.",
    draw(film("360p", "1080p", "1080p", now=2), f"{FAST} Mb/s", f"{after_three:.0f} s ready", now="get", moves=[go("get", tag="1080p", ms=1800)]),
)
step(
    "The train enters the hills. The next one in 1080p would take **30 seconds**.",
    draw(film("360p", "1080p", "1080p", trying="1080p"), f"{SLOW} Mb/s", (f"{after_three:.0f} s ready", "bad"), mark="bad", bad="get"),
)
step(
    "So the player takes it in **360p**: 3 seconds. Softer, but it doesn't stop.",
    draw(film("360p", "1080p", "1080p", "360p", now=1), f"{SLOW} Mb/s", f"{after_four:.0f} s ready", now="get", moves=[go("get", tag="360p", ms=1800)]),
)
step(
    "The line is back, and so is 1080p. **The player decides, one segment at a time.**",
    draw(film("360p", "1080p", "1080p", "360p", "1080p", now=1), f"{FAST} Mb/s", f"{after_five:.0f} s ready", now="get", moves=[go("get", tag="1080p", ms=1800)]),
)
