"""Twenty requests and a burst of ten: two counts let all of them in, one shared count does not."""

from visuals import at, go, scene, step

BURST, SENT = 10, 20
each = SENT // 2
assert min(each, BURST) * 2 == 20

s = scene(wide=(680, 292), narrow=(340, 446))
s.part("app", "phone", at(56, 130), at(76, 46), name="Surf app")
s.part("split", "balancer", at(200, 130), at(264, 46), name="Balancer")
s.part("a", "shield", at(370, 56, value=(0, 72), badge=(88, -26)), at(76, 202, value=(0, 72), badge=(0, -48)), name="Gateway A")
s.part("b", "shield", at(370, 204, value=(0, 72), badge=(88, -26)), at(264, 202, value=(0, 72), badge=(0, -48)), name="Gateway B")
s.part("store", "cache", at(600, 130, value=(0, 72)), at(170, 358, value=(0, 72)), name="Shared store")
s.wire("in", "app", "split")
s.wire("to_a", "split", "a", points=[(243, 122), (286, 122), (286, 56), (338, 56)], narrow={"points": [(250, 104), (250, 114), (76, 114), (76, 136)]})
s.wire("to_b", "split", "b", points=[(243, 138), (286, 138), (286, 204), (338, 204)], narrow={"points": [(264, 104), (264, 136)]})
s.wire("ask_a", "a", "store", points=[(402, 56), (530, 56), (530, 122), (562, 122)], narrow={"points": [(76, 292), (76, 346), (132, 346)]})
s.wire("ask_b", "b", "store", points=[(402, 204), (530, 204), (530, 138), (562, 138)], narrow={"points": [(264, 292), (264, 346), (208, 346)]})
apart = ["ask_a", "ask_b"]
idle = {"store": "not used yet"}

step(
    "The surf app may send 10 at once. It sends **20**, and they are split evenly.",
    s.draw(now=["in", "to_a", "to_b"], hidden=apart, values=idle | {"a": "0 seen", "b": "0 seen"}, moves=[go("in", tag="20 requests")]),
)
step(
    "Gateway A counts to 10. That is within the limit, so all 10 get in.",
    s.draw(now="to_a", hidden=apart, values=idle | {"a": ("10 seen", "now"), "b": "0 seen"}, badges={"a": ("10 in", "done")}, moves=[go("to_a", tag="10")]),
)
step(
    "Gateway B does the same. **20 got in where 10 should.**",
    s.draw(
        bad=["a", "b"], hidden=apart, values=idle | {"a": ("10 seen", "bad"), "b": ("10 seen", "bad")},
        badges={"a": ("10 in", "bad"), "b": ("10 in", "bad")}, moves=[go("to_b", tag="10")],
    ),
)
left = BURST - each
assert left == 0
asking = {"a": "asks the store", "b": "asks the store"}
step(
    "Now both ask **one shared bucket**. A's requests take its 10 tokens.",
    s.draw(now="ask_a", values=asking | {"store": (f"{left} tokens left", "now")}, badges={"a": ("10 in", "done")}, moves=[go("ask_a", tag="10 tokens?", round=True, ms=2000)]),
)
step(
    "B finds it empty. **One count, so one limit**, however many gateways there are.",
    s.draw(
        now="ask_b", values=asking | {"store": f"{left} tokens left"}, badges={"a": ("10 in", "done"), "b": "10 refused"},
        moves=[go("ask_b", tag="10 tokens?", round=True, ms=2000)],
    ),
)
