"""A load balancer checks its servers, and one that is sick gets no more requests."""

from visuals import at, go, scene, step

s = scene(wide=(680, 300), narrow=(340, 346))
s.part("ana", "browser", (66, 146), (170, 32))
s.part("lb", "balancer", (270, 146), at(170, 140, beside=True), name="Load balancer")
SERVERS = [1, 2, 3]
for n in SERVERS:
    x = 60 + (n - 1) * 110
    s.part(
        f"s{n}", "server", at(530, 46 + (n - 1) * 102, beside=True, badge=(84, 28)),
        at(x, 262, badge=(0, 70)), name=f"Server {n}",
    )
s.wire("in", "ana", "lb", narrow={"points": [(170, 66), (170, 104)]})
for n in SERVERS:
    y, x = 46 + (n - 1) * 102, 60 + (n - 1) * 110
    shift = 146 + (n - 2) * 14
    s.wire(
        f"w{n}", "lb", f"s{n}",
        points=[(313, shift), (400, shift), (400, y), (496, y)] if n != 2 else [(313, 146), (496, 146)],
        narrow={"points": [(170 + (n - 2) * 14, 176), (170 + (n - 2) * 14, 200), (x, 200), (x, 222)] if n != 2 else [(170, 176), (170, 222)]},
    )
ways = ["w1", "w2", "w3"]
ok = {f"s{n}": ("200", "done") for n in SERVERS}
sick = ok | {"s2": ("no answer", "bad")}

step(
    "The load balancer checks each server. All of them say `200`.",
    s.draw(now=ways, badges=ok, moves=[go(w, round=True, ms=2200) for w in ways]),
)
step(
    "So requests such as `GET /users/42` are spread over all three.",
    s.draw(now=["in", *ways], badges=ok, moves=[go("in", "w1", ms=1700), go("in", "w2", ms=2300), go("in", "w3", ms=2900)]),
)
step(
    "At the next check, server 2 **does not answer**.",
    s.draw(now=["w1", "w3"], bad=["w2", "s2"], badges=sick, moves=[go("w1", round=True), go("w2"), go("w3", round=True)]),
)
step(
    "It **leaves the rotation**. New requests go to servers 1 and 3.",
    s.draw(now=["in", "w1", "w3"], bad="s2", badges=sick, hidden="w2", moves=[go("in", "w1", ms=1700), go("in", "w3", ms=2500)]),
)
step(
    "Once it passes the check again, it gets requests again.",
    s.draw(now=["w2"], badges=ok, moves=[go("w2", round=True, ms=2200)]),
)
