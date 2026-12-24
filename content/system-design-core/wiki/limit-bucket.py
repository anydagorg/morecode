"""A bucket of ten tokens empties at once and refills one a second."""

from visuals import at, go, scene, step

SIZE, RATE = 10, 1  # tokens, and tokens a second
tokens, last = SIZE, 0


def take(now, wanted=1):
    """Refills for the time that went by, then takes what it can. Gives how many got one."""
    global tokens, last
    tokens = min(SIZE, tokens + (now - last) * RATE)
    last = now
    got = min(tokens, wanted)
    tokens -= got
    return got


s = scene(wide=(680, 236), narrow=(340, 262))
s.part("app", "phone", at(70, 66, badge=(62, -36)), at(50, 66, badge=(0, -50)), name="Surf app")
s.part("gate", "shield", at(330, 66, badge=(64, -36)), at(170, 66, badge=(0, -50)), name="Gateway")
s.part("api", "server", at(600, 66, badge=(0, -50)), at(284, 66, badge=(0, -50)), name="Forecast API")
s.part("bucket", "none", at(96, 186, value=(0, 24)), at(170, 218, value=(0, 24)), name="Bucket")
for i in range(SIZE):
    s.part(f"t{i}", "block", at(186 + i * 32, 198, size=(26, 26)), at(35 + i * 30, 180, size=(24, 24)))
s.wire("ask", "app", "gate")
s.wire("pass", "gate", "api")
s.wire("look", "gate", "t4", plain=True, points=[(330, 126), (330, 176)], narrow={"points": [(170, 126), (170, 160)]})


def bucket():
    return {f"t{i}": 1 for i in range(tokens)}


def holds(mark=None):
    return {"bucket": (f"{tokens} of {SIZE}", mark) if mark else f"{tokens} of {SIZE}"}


step(
    "The surf app has a bucket of **10 tokens**. One request costs one token.",
    s.draw(filled=bucket(), values=holds()),
)
assert take(0, 10) == 10 and tokens == 0
step(
    "It opens a map and asks 10 times at once. All 10 get in.",
    s.draw(
        now=["ask", "look", "pass"], filled=bucket(), values=holds(), badges={"api": ("10 in", "done")},
        moves=[go("ask", "pass", tag="10 requests", ms=2000)],
    ),
)
assert take(0) == 0
step(
    "Request 11 finds the bucket **empty** and gets a `429`.",
    s.draw(
        bad=["ask", "look"], back="ask", filled=bucket(), values=holds("bad"), badges={"app": ("429", "bad")},
        moves=[go("ask", "-ask", tag="request 11", ms=2000)],
    ),
)
assert take(3, 0) == 0 and tokens == 3
step(
    "One token comes back each second. After 3 seconds there are 3.",
    s.draw(now=["t0", "t1", "t2"], filled=bucket(), values=holds("now")),
)
assert take(3) == 1 and tokens == 2
step(
    "The next request takes one and gets in. **A burst passes, a flood doesn't.**",
    s.draw(
        now=["ask", "look", "pass"], filled=bucket(), values=holds(), badges={"api": ("1 in", "done")},
        moves=[go("ask", "pass", tag="request 12", ms=2000)],
    ),
)
