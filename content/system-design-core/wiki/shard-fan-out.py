"""A question for all 64 shards, then the same answer from the cache."""

from visuals import at, go, scene, step

SHARDS = [1, 2, 3, 64]
s = scene(wide=(680, 330), narrow=(340, 384))
s.part("browser", "browser", (56, 196), at(90, 36, beside=True), name="Browser")
s.part("app", "server", at(236, 196, badge=(0, 74)), at(90, 150, badge=(62, -46)), name="Server")
s.part("cache", "cache", at(400, 44, beside=True, badge=(80, -26)), at(262, 150, badge=(0, -46)), name="Cache")
s.wire("ask", "browser", "app", narrow={"points": [(90, 70), (90, 110)]})
s.wire("copy", "app", "cache", points=[(236, 156), (236, 44), (362, 44)], narrow={"points": [(124, 150), (224, 150)]})
for i, n in enumerate(SHARDS):
    y = 36 + i * 72 + (n == 64) * 40
    x = [38, 110, 182, 302][i]
    s.part(f"s{n}", "database", at(560, y, 0.8, beside=True), at(x, 322, 0.8), name=f"Shard {n}")
    s.wire(
        f"w{n}", "app", f"s{n}", points=[(270, 196 + (i - 1.5) * 10), (531, y)],
        narrow={"points": [(90 + (i - 1.5) * 12, 212), (x, 289)]},
    )
s.part("more", "none", at(560, 236), at(242, 322), name="…")
wires = [f"w{n}" for n in SHARDS]

step(
    "Someone asks for the **top 10 posts** of the whole site.",
    s.draw(now="ask", moves=[go("ask", tag="top 10 posts")]),
)
step(
    "No single shard knows. The server has to ask **all 64**.",
    s.draw(now=wires, badges={"app": ("64 calls", "bad")}, moves=[go(w) for w in wires]),
)
step(
    "It waits for every answer, then merges them into one top 10.",
    s.draw(now=wires, back=wires, badges={"app": ("merged", "done")}, moves=[go(f"-{w}") for w in wires]),
)
step(
    "It keeps the result in the cache for **5 minutes**.",
    s.draw(now="copy", filled={"cache": 1}, badges={"cache": "5 min"}, moves=[go("copy", tag="top 10")]),
)
step(
    "The next thousand requests read that copy. **No shard is asked.**",
    s.draw(
        now=["ask", "copy"], filled={"cache": 1}, badges={"cache": ("hit", "done")},
        moves=[go("ask", "copy", tag="top 10 posts", round=True, ms=2400)],
    ),
)
