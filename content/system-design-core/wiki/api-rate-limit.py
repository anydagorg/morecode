"""Ten booking attempts a minute: the eleventh gets a 429."""

from visuals import at, go, scene, step

LIMIT = 10
s = scene(wide=(680, 186), narrow=(340, 420))
s.part("user", "phone", at(70, 74, badge=(6, -48)), at(170, 62, badge=(64, -14)), name="User 42")
s.part("gateway", "shield", at(340, 74, value=(0, 82)), at(170, 218, value=(96, 0)), name="API gateway")
s.part("booking", "server", (610, 74), (170, 360), name="Bookings")
s.wire("ask", "user", "gateway")
s.wire("pass", "gateway", "booking")


def count(n):
    return f"{n} of {LIMIT}"


step(
    "User 42 may try to book **10 times a minute**. The gateway counts.",
    s.draw(now=["ask", "pass"], values={"gateway": count(1)}, moves=[go("ask", "pass", tag="POST booking")]),
)
step(
    "Nine more attempts pass. The limit is reached.",
    s.draw(now=["ask", "pass"], values={"gateway": count(1 + 9)}, moves=[go("ask", "pass", tag="9 more")]),
)
assert 1 + 9 == LIMIT
step(
    "Attempt 11 comes in the same minute. It **stops at the gateway**.",
    s.draw(bad="ask", values={"gateway": (count(LIMIT), "bad")}, moves=[go("ask", tag="attempt 11")]),
)
step(
    "The answer is `429 Too Many Requests`. The booking server sees nothing.",
    s.draw(
        bad="ask", back="ask", values={"gateway": (count(LIMIT), "bad")},
        badges={"user": ("429", "bad")}, moves=[go("-ask", tag="429")],
    ),
)
step(
    "In the next minute the count starts again, and a booking passes.",
    s.draw(now=["ask", "pass"], values={"gateway": count(1)}, moves=[go("ask", "pass", tag="POST booking")]),
)
