"""A new post meets a saved answer, and is found 34 seconds after it was written."""

from visuals import at, go, scene, step

START, SAVED, INDEXED, AGAIN, LATER = 0, 2, 5, 20, 34
KEEP, PROMISE = 30, 60
assert SAVED < INDEXED < AGAIN < SAVED + KEEP < LATER < PROMISE


def clock(second):
    return f"21:04:{second:02}"


s = scene(wide=(680, 280), narrow=(340, 420))
s.part("clock", "none", at(50, 122, value=(0, 26)), at(56, 24, value=(0, 26)), name="Time")
s.part("elin", "phone", at(190, 54), at(44, 118), name="Elin")
s.part("indexer", "server", at(380, 54), at(170, 118), name="Indexer", note="and its log")
s.part("lists", "block", at(590, 54, size=(150, 60)), at(170, 376, size=(150, 60)), name="meteor, newest")
s.part("people", "browser", at(190, 206, badge=(0, -46)), at(44, 242, badge=(20, -42)), name="Searches")
s.part("saved", "cache", at(380, 206, badge=(0, -48)), at(170, 242, badge=(86, -20)), name="Saved answers")
s.wire("post", "elin", "indexer")
s.wire("add", "indexer", "lists", narrow={"points": [(204, 118), (310, 118), (310, 376), (249, 376)]})
s.wire("ask", "people", "saved")
s.wire("miss", "saved", "lists", points=[(418, 206), (590, 206), (590, 92)], narrow={"points": [(170, 302), (170, 338)]})
OLD, NEW = "347, 322", "358, 347, 322"

step(
    "21:04:00. Elin posts number 358. The indexer will need **up to 5 seconds**.",
    s.draw(now="post", values={"clock": clock(START), "lists": OLD}, moves=[go("post", tag="post 358")]),
)
step(
    "21:04:02. Maya searches for `meteor`. The answer is **saved for 30 seconds**.",
    s.draw(now=["ask", "miss"], filled={"saved": 1}, values={"clock": clock(SAVED), "lists": OLD}, moves=[go("ask", "miss", tag="meteor", ms=2200)]),
)
step(
    "21:04:05. Post 358 is **in the list**. The saved answer doesn't know it.",
    s.draw(now="add", filled={"saved": 1}, values={"clock": clock(INDEXED), "lists": (NEW, "now")}, moves=[go("add", tag="358")]),
)
step(
    "21:04:20. Theo gets the saved answer. **Quick, but without Elin's post.**",
    s.draw(now="ask", filled={"saved": 1}, values={"clock": clock(AGAIN), "lists": NEW}, badges={"saved": (f"{AGAIN - SAVED} s old", "bad")}, moves=[go("ask", tag="meteor", round=True, ms=2000)]),
)
step(
    "21:04:34. That answer has ended, so the list is read. **5 + 30 is under 60.**",
    s.draw(now=["ask", "miss"], filled={"saved": 1}, values={"clock": clock(LATER), "lists": NEW}, badges={"people": ("358 found", "done")}, moves=[go("ask", "miss", tag="meteor", ms=2200)]),
)
