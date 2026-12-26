"""A circuit breaker opens, waits, tries once and closes."""

from visuals import at, go, scene, step

s = scene(wide=(680, 136), narrow=(340, 400))
s.part("app", "server", (70, 70), at(120, 46, beside=True), name="Bookings")
s.part("breaker", "shield", at(330, 70, badge=(0, -54)), at(120, 196, beside=True, badge=(74, -28)), name="Circuit breaker")
s.part("api", "server", at(600, 70, badge=(0, -54)), at(120, 346, beside=True, badge=(82, -28)), name="Payment API")
s.wire("call", "app", "breaker")
s.wire("on", "breaker", "api")

step(
    "`POST /charges` keeps failing: the payment API is **down**.",
    s.draw(now="call", bad=["on", "api"], badges={"api": ("down", "bad")}, moves=[go("call", "on", tag="POST /charges")]),
)
step(
    "After enough failures the breaker **opens**. Calls fail at once.",
    s.draw(
        bad=["call", "api"], hidden="on", badges={"breaker": ("open", "bad"), "api": ("down", "bad")},
        moves=[go("call", tag="POST /charges", round=True, ms=1600)],
    ),
)
step(
    "It **waits**. No calls get through, so the API has room to recover.",
    s.draw(open="call", hidden="on", badges={"breaker": "waiting"}),
)
step(
    "Then it lets **one** trial call through. It works.",
    s.draw(now=["call", "on"], badges={"breaker": "trial", "api": ("200", "done")}, moves=[go("call", "on", tag="trial")]),
)
step(
    "So the breaker **closes**, and calls flow again.",
    s.draw(
        now=["call", "on"], badges={"breaker": ("closed", "done"), "api": ("200", "done")},
        moves=[go("call", "on", ms=1500), go("call", "on", ms=2200), go("call", "on", ms=2900)],
    ),
)
