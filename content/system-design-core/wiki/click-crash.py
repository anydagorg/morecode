"""A counter crashes in the middle of a minute. The next one goes on from the saved copy."""

from visuals import at, go, scene, step

SAVED, PLACE, MORE = 31, 500, 8
count, last = SAVED + MORE, PLACE + MORE
assert (count, last) == (39, 508)

s = scene(wide=(680, 270), narrow=(340, 392))
s.part("log", "queue", at(80, 126, value=(0, 72)), at(80, 60, value=(0, 72)), name="Log")
s.part("counter", "server", at(300, 126, value=(0, 72), badge=(0, -54)), at(250, 60, value=(0, 72), badge=(0, -48)), name="Counter")
s.part("table", "block", at(560, 56, size=(150, 60), badge=(0, 46)), at(84, 292, size=(130, 60), badge=(0, 46)), name="Table, 14:05")
s.part("copy", "file", at(560, 178, value=(0, 72)), at(256, 292, value=(0, 72)), name="Saved copy")
s.wire("read", "log", "counter")
s.wire("write", "counter", "table", shift=-10, bend=430, narrow={"points": [(242, 150), (242, 200), (84, 200), (84, 254)]})
s.wire("save", "counter", "copy", shift=10, bend=430, narrow={"points": [(262, 150), (262, 256)]})


def held(n, place):
    return f"{n}, up to {place}"


copy = {"copy": held(SAVED, PLACE)}
step(
    "Every 10 seconds the counter writes its count, then saves it **with its place**.",
    s.draw(
        now=["write", "save"], values={"log": "500 read", "counter": held(SAVED, PLACE), "table": str(SAVED)} | copy,
        moves=[go("write", tag=str(SAVED)), go("save", tag=held(SAVED, PLACE))],
    ),
)
step(
    "It reads clicks 501 to 508, all for this ad, and writes **39**.",
    s.draw(
        now=["read", "write"], values={"log": "508 read", "counter": held(count, last), "table": (str(count), "now")} | copy,
        moves=[go("read", "write", tag="8 clicks", ms=2400)],
    ),
)
step(
    "It crashes **before it saves**. What it had in memory is gone.",
    s.draw(bad="counter", values={"log": "508 read", "table": str(count)} | copy, badges={"counter": ("crashed", "bad")}),
)
step(
    "A new counter loads the saved copy: a count of 31, up to click 500.",
    s.draw(
        now="save", back="save", values={"log": "500 read", "counter": held(SAVED, PLACE), "table": str(count)} | copy,
        moves=[go("-save", tag=held(SAVED, PLACE))],
    ),
)
assert count + MORE == 47
step(
    "It reads the 8 again and **writes 39 over 39**. Adding 8 would have made 47.",
    s.draw(
        now=["read", "write"], values={"log": "508 read", "counter": held(count, last), "table": str(count)} | copy,
        badges={"table": ("still right", "done")}, moves=[go("read", "write", tag="8 clicks", ms=2400)],
    ),
)
