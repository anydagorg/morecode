"""Ines taps twice. Both clicks carry the same view id, so one of them counts."""

from visuals import at, go, scene, step

s = scene(wide=(680, 196), narrow=(340, 330))
s.part("ines", "phone", at(44, 70), at(48, 60), name="Ines")
s.part("api", "server", at(180, 70), at(160, 60), name="Server")
s.part("log", "queue", at(328, 70, value=(0, 74)), at(272, 60, value=(0, 74)), name="Log")
s.part("counter", "server", at(476, 70, value=(0, 74), badge=(0, -50)), at(272, 226, value=(0, 74), badge=(-78, -40)), name="Counter")
s.part("count", "block", at(622, 70, size=(100, 60)), at(84, 226, size=(116, 60)), name="14:05")
s.wire("tap", "ines", "api")
s.wire("save", "api", "log")
s.wire("read", "log", "counter", narrow={"points": [(272, 152), (272, 186)]})
s.wire("add", "counter", "count")

seen, count = set(), 8


def read(view):
    """What the counter does with one click."""
    global count
    known = view in seen
    seen.add(view)
    count += not known
    return known


def views():
    return ", ".join(map(str, sorted(seen)))


both = {"log": "81, 81"}
step(
    "The shop is slow to open, so Ines taps again. Both clicks say **view 81**.",
    s.draw(now="tap", values={"count": "8", "counter": "views: none"}, moves=[go("tap", tag="view 81, twice", ms=1800)]),
)
step(
    "Both go into the log. **Nothing is thrown away** there.",
    s.draw(now="save", values=both | {"count": "8", "counter": "views: none"}, moves=[go("save", tag="view 81, twice", ms=1800)]),
)
assert not read(81)
assert count == 9
step(
    "The counter reads the first. View 81 is new, so 8 becomes **9**.",
    s.draw(now=["read", "add"], values=both | {"count": ("9", "now"), "counter": f"views: {views()}"}, moves=[go("read", "add", tag="view 81", ms=2200)]),
)
assert read(81)
assert count == 9
step(
    "It reads the second. It knows view 81 already, so the count **stays at 9**.",
    s.draw(
        now="read", values=both | {"count": "9", "counter": f"views: {views()}"}, badges={"counter": ("known", "bad")},
        moves=[go("read", tag="view 81")],
    ),
)
assert not read(97)
assert count == 10
step(
    "The next page shows the ad again: view 97. **One view counts once.**",
    s.draw(
        now=["tap", "save", "read", "add"], filled={"count": 1}, values={"log": "81, 81, 97", "count": "10", "counter": f"views: {views()}"},
        moves=[go("tap", "save", "read", "add", tag="view 97", ms=3400)],
    ),
)
