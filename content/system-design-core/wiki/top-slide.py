"""The last hour of one video: one minute comes in, one goes out, and 59 are left alone."""

from visuals import at, go, scene, step

# Thousands of views of Penguin race, by minute. The middle one stands for 57 minutes.
MINUTES = [("14:05", 210), ("14:06", 14), ("57 more", 664), ("15:04", 12), ("15:05", 10)]
assert len(range(14 * 60 + 7, 15 * 60 + 4)) == 57
views = [n for _, n in MINUTES]
total = sum(views[:4])
assert total == 900

s = scene(wide=(680, 250), narrow=(340, 276))
XS = [76 + i * 132 for i in range(5)]
SMALL = [(30, 56), (92, 56), (164, 76), (238, 60), (306, 60)]
for i, (name, _) in enumerate(MINUTES):
    s.part(f"m{i}", "block", at(XS[i], 84, size=(118, 58)), at(SMALL[i][0] + 2, 84, size=(SMALL[i][1], 58)), name=name)
s.part("total", "block", at(340, 208, size=(190, 64), badge=(0, -54)), at(170, 236, size=(170, 64), badge=(0, -54)), name="Penguin race")
for name, first, last in (("old", 0, 3), ("new", 1, 4)):
    a, b = XS[first] - 59, XS[last] + 59
    small_a, small_b = SMALL[first][0] + 2 - SMALL[first][1] / 2, SMALL[last][0] + 2 + SMALL[last][1] / 2
    s.wire(
        name, f"m{first}", f"m{last}", label="the last hour", width=5, plain=True, points=[(a, 38), (b, 38)],
        narrow={"points": [(small_a, 38), (small_b, 38)]},
    )
s.wire("out", "m0", "total", points=[(76, 121), (76, 208), (237, 208)], narrow={"points": [(32, 121), (32, 236), (77, 236)]})
s.wire("in", "m4", "total", points=[(604, 121), (604, 208), (443, 208)], narrow={"points": [(308, 121), (308, 236), (263, 236)]})


def draw(first, badge=None, **more):
    """The window begins at the minute `first`."""
    window = "old" if first == 0 else "new"
    values = {f"m{i}": f"{n}k" for i, n in enumerate(views)} | {"total": f"{total}k views"}
    return s.draw(
        values=values, filled={f"m{i}": 1 for i in range(first, first + 4)}, now=[window, *more.pop("now", [])], hidden=[{"old": "new", "new": "old"}[window], *more.pop("hide", [])],
        badges={"total": badge} if badge else None, **more,
    )


step("At 15:05 the last hour is 60 minutes, and they add up to **900k** views.", draw(0, hide=["in", "out"]))
total += views[4]
assert total == 910
step(
    "A minute later, 15:05 is complete. **Add** its 10k views.",
    draw(0, badge=("+10k", "now"), now=["in"], hide=["out"], moves=[go("in", tag="+10k", ms=1800)]),
)
total -= views[0]
assert total == 700 == sum(views[1:])
step(
    "14:05 is now too old. **Subtract** its 210k views.",
    draw(1, badge=("-210k", "bad"), bad="out", hide=["in"], moves=[go("out", tag="-210k", ms=1800)]),
)
step("**One minute in, one minute out.** The other 59 were never touched.", draw(1, hide=["in", "out"]))
