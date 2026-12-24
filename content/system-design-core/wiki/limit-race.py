"""Two gateways read the last token at the same time, and then the check becomes one step."""

from visuals import at, go, scene, step

s = scene(wide=(680, 300), narrow=(340, 364))
s.part("a", "shield", at(130, 60, value=(0, 72), badge=(78, -26)), at(76, 236, value=(0, 72), badge=(0, 104)), name="Gateway A")
s.part("b", "shield", at(130, 208, value=(0, 72), badge=(78, -26)), at(264, 236, value=(0, 72), badge=(0, 104)), name="Gateway B")
s.part("store", "cache", at(530, 134, value=(0, 72)), at(170, 46, value=(100, 0)), name="Surf app's bucket")
s.wire("ask_a", "a", "store", points=[(162, 60), (330, 60), (330, 124), (492, 124)], narrow={"points": [(76, 196), (76, 146), (156, 146), (156, 108)]})
s.wire("ask_b", "b", "store", points=[(162, 208), (330, 208), (330, 144), (492, 144)], narrow={"points": [(264, 196), (264, 146), (184, 146), (184, 108)]})

tokens = 1
saw_a = tokens
step(
    "**One token** is left. Gateway A reads the count and sees 1.",
    s.draw(now="ask_a", back="ask_a", values={"store": "1 token", "a": (f"sees {saw_a}", "now")}, moves=[go("ask_a", tag="how many?", round=True, ms=1800)]),
)
saw_b = tokens
step(
    "Before A has written anything, gateway B reads it and sees 1 too.",
    s.draw(now="ask_b", back="ask_b", values={"store": "1 token", "a": f"sees {saw_a}", "b": (f"sees {saw_b}", "now")}, moves=[go("ask_b", tag="how many?", round=True, ms=1800)]),
)
tokens = saw_a - 1
tokens = saw_b - 1
assert tokens == 0
step(
    "Both let a request in and write 0. **Two got in with one token.**",
    s.draw(
        bad=["ask_a", "ask_b"], values={"store": ("0 tokens", "bad"), "a": "sees 1", "b": "sees 1"},
        badges={"a": ("1 in", "bad"), "b": ("1 in", "bad")}, moves=[go("ask_a", tag="write 0"), go("ask_b", tag="write 0")],
    ),
)
step(
    "Now A sends **one command**: take a token if there is one. It gets it.",
    s.draw(now="ask_a", values={"store": ("0 tokens", "now")}, badges={"a": ("1 in", "done")}, moves=[go("ask_a", tag="take one", round=True, ms=1800)]),
)
step(
    "B's command runs after A's and finds none. **One token, one request.**",
    s.draw(now="ask_b", values={"store": "0 tokens"}, badges={"a": ("1 in", "done"), "b": "refused"}, moves=[go("ask_b", tag="take one", round=True, ms=1800)]),
)
