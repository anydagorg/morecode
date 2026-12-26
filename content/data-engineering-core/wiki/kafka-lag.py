"""A counter is off for half an hour. Its lag grows, and is worked off in ten minutes."""

from visuals import at, go, scene, step

COMES, READS, BLOCK = 100, 400, 5 * 60  # clicks a second, and the seconds in one block
EACH = COMES * BLOCK
assert EACH == 30_000

s = scene(wide=(680, 236), narrow=(340, 330))
NAMES = [f"09:{5 * i:02}" for i in range(8)]
for i, name in enumerate(NAMES):
    s.part(f"b{i}", "block", at(43 + i * 84.8, 40, size=(80, 58)), at(43 + i % 4 * 84.6, [36, 100][i // 4], size=(80, 58)), name=name)
s.part("now", "clock", at(56, 158, 0.9, value=(0, 66)), at(56, 214, 0.9, value=(0, 66)), name="Time")
s.part("counter", "server", at(340, 158, 0.9, badge=(140, 0)), at(170, 214, 0.9, badge=(0, 72)), name="Counter")
s.wire("read", "b3", "counter", points=[(340, 72), (340, 122)], narrow={"points": [(170, 132), (170, 178)]})


def show(say, minute, start, reading=False, **drawn):
    """At 09:`minute`, by a counter that has read since 09:`start` what it had not before."""
    written = minute // 5
    read = min(written, (minute - start) * 60 * READS // EACH) if minute > start else 0
    lag = minute * 60 * COMES - read * EACH
    assert lag == (written - read) * EACH
    values = {f"b{i}": "not yet" if i >= written else "read" if i < read else f"{EACH:,}" for i in range(8)}
    badge = f"lag {lag:,}"
    step(
        say,
        s.draw(
            values=values | {"now": f"09:{minute:02}"}, filled={f"b{i}": 1 for i in range(read, written)},
            badges={"counter": (badge, "bad") if not reading and lag else (badge, "done") if not lag else badge},
            hidden=[] if reading else ["read"], now=["read"] if reading else [], **drawn,
        ),
    )
    return lag


START = 30
show("09:00. The counter has read everything. A block is five minutes of clicks to come.", 0, START)
assert show("09:30. The counter has been **off** for half an hour. 180,000 clicks wait for it.", 30, START, bad="counter") == 180_000
assert show("09:35. It's back and reads 400 a second, while 100 come in. Four blocks read, **three left**.", 35, START, True, moves=[go("read", tag="400 a second", ms=1600)]) == 90_000
assert show("09:40. **Caught up**, 10 minutes after it started again. Nothing was lost.", 40, START, True, moves=[go("read", tag="400 a second", ms=1600)]) == 0
