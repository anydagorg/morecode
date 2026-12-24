"""Maya opens the app: the stack is ready, and each card is checked at the last moment."""

from visuals import at, go, scene, step

READY, TAKE, GONE, CARDS, LOW = 100, 22, 2, 20, 20
left = READY - GONE
assert TAKE - GONE == CARDS
assert left == 98

s = scene(wide=(680, 300), narrow=(340, 462))
s.part("maya", "phone", at(56, 144, value=(0, 72)), at(170, 40, value=(76, 0)), name="Maya")
s.part("api", "server", at(240, 144), at(170, 160), name="Server")
s.part("stack", "cache", at(430, 76, value=(0, -50)), at(76, 282, value=(84, 0)), name="Stack")
s.part("builder", "server", at(604, 76), at(76, 404), name="Builder")
s.part("people", "database", at(430, 222, value=(98, 0)), at(264, 282, value=(0, 72)), name="People")
s.wire("ask", "maya", "api")
s.wire("next", "api", "stack", shift=-10, bend=330, narrow={"shift": -14, "bend": 234})
s.wire("check", "api", "people", shift=10, bend=330, narrow={"shift": 14, "bend": 234})
s.wire("fill", "builder", "stack")

step(
    f"Maya opens the app. Her stack is ready: **{READY} ids**, best first.",
    s.draw(now="ask", filled={"stack": 3}, values={"stack": f"{READY} ids"}, moves=[go("ask", tag="GET /v1/stack", ms=1600)]),
)
step(
    f"The server reads the first {TAKE}. That is one quick look in memory.",
    s.draw(now="next", filled={"stack": 3}, values={"stack": f"{READY} ids"}, moves=[go("next", tag=f"first {TAKE}?", round=True, ms=2000)]),
)
step(
    "It reads their profiles **as they are now**. Adam has paused, Leon has moved.",
    s.draw(
        now="check", filled={"stack": 3}, values={"stack": f"{READY} ids", "people": (f"{GONE} don't fit", "bad")},
        moves=[go("check", tag=f"{TAKE} ids", round=True, ms=2000)],
    ),
)
step(
    f"Those two go, and Maya gets **{CARDS} cards that are still right**.",
    s.draw(
        now="ask", back="ask", filled={"stack": 3}, values={"stack": f"{left} ids", "maya": (f"{CARDS} cards", "now")},
        moves=[go("-ask", tag=f"{CARDS} cards")],
    ),
)
more = READY - LOW
assert LOW + more == READY
step(
    f"With {LOW} left, the builder adds {more} more. **Ready early, checked late.**",
    s.draw(now="fill", filled={"stack": 3}, values={"stack": (f"{READY} ids", "now"), "maya": "swiping"}, moves=[go("fill", tag=f"{more} ids")]),
)
