"""A deep dive: a hot key is found in the Twitter design, and fixed."""

from visuals import at, go, scene, step

KEY = "taylorswift"
s = scene(wide=(680, 300), narrow=(340, 420))
for i in range(3):
    s.part(f"p{i}", "person", at(40, 62 + i * 88, 0.7), at(80 + i * 90, 32, 0.7))
s.part("api", "server", at(250, 150, badge=(0, -56)), at(170, 152, badge=(98, 0)), name="Feed service")
for i, name in enumerate("ABC"):
    s.part(
        f"n{i}", "cache",
        at(490, 50 + i * 100, beside=True, badge=(98, -24), value=(98, 24)),
        at(58 + i * 112, 288, badge=(0, 100), value=(0, 72)),
        name=f"Cache {name}",
    )
    y = 150 + (i - 1) * 16
    s.wire(
        f"in{i}", f"p{i}", "api",
        points=[(62, 62 + i * 88), (130, 62 + i * 88), (130, y), (216, y)] if i != 1 else [(62, 150), (216, 150)],
        narrow={"points": [(80 + i * 90, 60), (80 + i * 90, 84), (170 + (i - 1) * 16, 84), (170 + (i - 1) * 16, 112)] if i != 1 else [(170, 60), (170, 112)]},
    )
    s.wire(
        f"to{i}", "api", f"n{i}",
        points=[(284, y), (380, y), (380, 50 + i * 100), (452, 50 + i * 100)] if i != 1 else [(284, 150), (452, 150)],
        narrow={"points": [(170 + (i - 1) * 16, 213), (170 + (i - 1) * 16, 232), (58 + i * 112, 232), (58 + i * 112, 250)] if i != 1 else [(170, 213), (170, 250)]},
    )
s.wire("up", "n1", "n0")
s.wire("down", "n1", "n2")
ins, tos, copies = ["in0", "in1", "in2"], ["to0", "to1", "to2"], ["up", "down"]
fast, slow = ("under 200 ms", "done"), ("over 200 ms", "bad")
all_ = {"n0": 1, "n1": 1, "n2": 1}

step(
    "The feed must render in under 200 ms. With normal traffic, it does.",
    s.draw(now=[*ins, *tos], hidden=copies, filled=all_, badges={"api": fast}, moves=[go(a, b) for a, b in zip(ins, tos)]),
)
step(
    "Look for a **hot key**: everyone asks for `taylorswift`, on cache B.",
    s.draw(
        now=[*ins, "to1"], hidden=copies, filled={**all_, "n1": 2}, values={"n1": KEY},
        moves=[go(a, "to1") for a in ins],
    ),
)
step(
    "Cache B is **overloaded**, and the feed misses its target.",
    s.draw(
        bad=["n1", "to1"], hidden=copies, filled={**all_, "n1": 3}, values={"n1": KEY},
        badges={"n1": ("overload", "bad"), "api": slow},
    ),
)
step(
    "The fix: **copy the key** to the other two.",
    s.draw(
        now=copies, filled={"n0": 2, "n1": 2, "n2": 2}, values={f"n{i}": KEY for i in range(3)},
        moves=[go(w, tag="copy") for w in copies],
    ),
)
step(
    "The reads spread out, and the feed is **fast again**.",
    s.draw(
        now=[*ins, *tos], hidden=copies, filled={"n0": 2, "n1": 2, "n2": 2}, badges={"api": fast},
        values={f"n{i}": KEY for i in range(3)}, moves=[go(a, b) for a, b in zip(ins, tos)],
    ),
)
step(
    "Say the **tradeoff**: fast reads, but each change must reach three copies.",
    s.draw(
        hidden=copies, filled={"n0": 2, "n1": 2, "n2": 2}, badges={"api": fast},
        values={f"n{i}": (KEY, "now") for i in range(3)},
    ),
)
