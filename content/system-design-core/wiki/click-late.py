"""Kofi's click reaches the log 22 seconds late, and still counts in its own minute."""

from visuals import at, go, scene, step


def seconds(time):
    h, m, sec = map(int, time.split(":"))
    return h * 3600 + m * 60 + sec


CLICK, SENT, CLOSED = "14:05:58", "14:06:20", "14:08:00"
assert seconds(SENT) - seconds(CLICK) == 22
assert seconds(CLOSED) - seconds("14:06:00") == 120

s = scene(wide=(680, 252), narrow=(340, 348))
s.part("clock", "none", at(60, 32, value=(0, 26)), at(56, 32, value=(0, 26)), name="Time")
s.part("api", "server", at(60, 150, badge=(0, 72)), at(56, 144, badge=(0, 72)), name="Server")
s.part("log", "queue", (230, 150), (170, 144), name="Log")
s.part("counter", "server", (400, 150), (284, 144), name="Counter")
s.part("five", "block", at(580, 78, size=(120, 60), badge=(0, -46)), at(84, 300, size=(120, 60), badge=(-18, -44)), name="14:05")
s.part("six", "block", at(580, 206, size=(120, 60)), at(256, 300, size=(120, 60)), name="14:06")
s.wire("send", "api", "log")
s.wire("read", "log", "counter")
s.wire("to5", "counter", "five", shift=-10, bend=470, narrow={"points": [(276, 202), (276, 228), (134, 228), (134, 262)]})
s.wire("to6", "counter", "six", shift=10, bend=470, narrow={"points": [(292, 202), (292, 262)]})

step(
    "14:05:58. Kofi clicks, but this server can't reach the log. It **keeps the click**.",
    s.draw(bad="send", values={"clock": CLICK, "five": "45", "six": "0"}, badges={"api": ("1 kept", "open")}),
)
step(
    "14:06:10. A new minute has begun, and clicks of other servers go into it.",
    s.draw(bad="send", now=["read", "to6"], values={"clock": "14:06:10", "five": "45", "six": "7"}, badges={"api": ("1 kept", "open")}, moves=[go("read", "to6", tag="7 clicks", ms=2200)]),
)
step(
    "14:06:20. The log is back, and the server sends the click, **22 seconds late**.",
    s.draw(now="send", values={"clock": SENT, "five": "45", "six": "15"}, moves=[go("send", tag=CLICK)]),
)
step(
    "The counter looks at the time **in the click**, so it goes into 14:05.",
    s.draw(now=["read", "to5"], values={"clock": SENT, "five": ("46", "now"), "six": "15"}, moves=[go("read", "to5", tag=CLICK, ms=2200)]),
)
step(
    "14:08:00. Two minutes after its end, **14:05 is closed**. The night does the rest.",
    s.draw(filled={"five": 1}, values={"clock": CLOSED, "five": "46", "six": "44"}, badges={"five": ("closed", "done")}),
)
