"""Everyone opens one post, on one cache node, until each feed server keeps a copy."""

from visuals import at, go, scene, step

SERVERS, KEEP, PEAK = 40, 10, 50_000
assert SERVERS / KEEP == 4 and PEAK == 3_000_000 / 60

s = scene(wide=(680, 330), narrow=(340, 410))
s.part("noor", "phone", at(60, 152, value=(6, 72)), at(170, 40, beside=True, value=(-92, 0)), name="Readers")
s.part("api", "server", at(270, 152, badge=(0, -56)), at(170, 156, badge=(96, 0)), name="Feed servers", note=f"{SERVERS} of them")
for i in range(3):
    s.part(f"n{i}", "cache", at(480, 46 + i * 106, 0.9, value=(112, 0)), at(56 + i * 114, 312, 0.9, value=(0, 68)), name=f"Node {i + 1}")
s.wire("open", "noor", "api", narrow={})
for i in range(3):
    y = 46 + i * 106
    s.wire(
        f"w{i}", "api", f"n{i}", points=[(304, 140 + i * 12), (380, 140 + i * 12), (380, y), (445, y)] if i != 1 else [(304, 152), (445, 152)],
        narrow={"points": [(158 + i * 12, 232), (158 + i * 12, 250), (56 + i * 114, 250), (56 + i * 114, 277)] if i != 1 else [(170, 232), (170, 277)]},
    )
lines = [f"w{i}" for i in range(3)]
full = {f"n{i}": 2 for i in range(3)}

step(
    "Posts are spread over the cache nodes by number. On a normal day that is **even**.",
    s.draw(now=lines, filled=full, values={"n1": "post 120"}, moves=[go(wire) for wire in lines]),
)
step(
    "The owlet hatches. Every page needs post 120, and only **node 2** has it.",
    s.draw(bad=["open", "w1", "n1"], filled=full, values={"noor": ("3M in a minute", "bad"), "n1": ("50,000 a second", "bad")}, moves=[go("open", "w1", tag="post 120?", ms=2200)]),
)
step(
    "So each feed server keeps the post in **its own memory** for 10 seconds.",
    s.draw(now="w1", back="w1", filled=full, values={"n1": "post 120"}, badges={"api": ("has 120", "now")}, moves=[go("w1", tag="post 120", round=True, ms=2000)]),
)
step(
    "The next pages are answered from there. The nodes don't see them.",
    s.draw(now="open", back="open", filled=full, values={"n1": "post 120"}, badges={"api": ("has 120", "done")}, moves=[go("open", tag="page 1", round=True, ms=2000)]),
)
step(
    "40 servers, one read each in 10 seconds: **4 a second in place of 50,000**.",
    s.draw(now="w1", done="n1", filled=full, values={"n1": ("4 a second", "done")}, badges={"api": ("has 120", "done")}, moves=[go("w1", tag="post 120?")]),
)
