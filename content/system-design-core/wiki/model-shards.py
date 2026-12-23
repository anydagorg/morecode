"""Where new posts land when a table is split by user, and when it is split by date."""

from visuals import at, go, scene, step

USERS = [42, 43, 44]
N = 3
assert [user % N for user in USERS] == [0, 1, 2], "each of the three has a shard of their own"
BY_USER = {f"s{i}": ", ".join(str(user + N * k) for k in range(3)) + "…" for i, user in enumerate(USERS)}
BY_DATE = {"s0": "October", "s1": "November", "s2": "December"}

s = scene(wide=(680, 300), narrow=(340, 416))
s.part("app", "server", (260, 140), at(170, 150, beside=True), name="Server")
for i, user in enumerate(USERS):
    y, x = 44 + i * 96, 58 + i * 112
    lane = (i - 1) * 9
    s.part(f"u{i}", "person", at(56, y, 0.8), at(x, 32, 0.8), name=f"user {user}")
    s.part(
        f"s{i}", "database",
        at(480, y, value=(100, 10), badge=(100, -18)), at(x, 296, value=(0, 72), badge=(0, 100)), name=f"Shard {i + 1}",
    )
    s.wire(
        f"in{i}", f"u{i}", "app",
        points=[(84, y), (150, y), (200, 140 + lane), (226, 140 + lane)],
        narrow={"points": [(x, 82), (x, 92), (170 + lane, 104), (170 + lane, 110)]},
    )
    s.wire(
        f"out{i}", "app", f"s{i}",
        points=[(294, 140 + lane), (330, 140 + lane), (400, y), (446, y)],
        narrow={"points": [(170 + lane, 190), (170 + lane, 202), (x, 246), (x, 257)]},
    )
for i in range(N):
    lane = (i - 1) * 9
    s.wire(
        f"hot{i}", "app", "s2",
        points=[(294, 140 + lane), (330, 140 + lane), (400, 236 + lane), (446, 236 + lane)],
        narrow={"points": [(170 + lane, 190), (170 + lane, 202), (282 + lane, 246), (282 + lane, 257)]},
    )
ins, outs, hots = ([f"{way}{i}" for i in range(N)] for way in ("in", "out", "hot"))

step("Posts are split by `user_id` over **three shards**, each its own database.", s.draw(values=BY_USER, hidden=hots))
step(
    "Users 42, 43 and 44 post at once. The writes **spread out**.",
    s.draw(now=[*ins, *outs], values=BY_USER, hidden=hots, moves=[go(a, b) for a, b in zip(ins, outs, strict=True)]),
)
step(
    "To list the posts of user 42, the server asks **one shard**.",
    s.draw(
        now=["in0", "out0"], values=BY_USER, badges={"s0": ("all posts", "done")}, hidden=hots,
        moves=[go("in0", "out0", tag="posts of 42", round=True, ms=2400)],
    ),
)
step("Now split the same posts **by date**. Each shard holds a month.", s.draw(values=BY_DATE, hidden=hots))
step(
    "It is December and all three post. Every write hits **the same shard**.",
    s.draw(
        now=ins, bad=[*hots, "s2"], values=BY_DATE, badges={"s2": ("overload", "bad")}, hidden=outs,
        moves=[go(a, b) for a, b in zip(ins, hots, strict=True)],
    ),
)
step(
    "Posts of user 42 are now on all three. **Split by what you look up most.**",
    s.draw(now=["in0", *outs], values=BY_DATE, hidden=hots, moves=[go("in0", way, round=True, ms=2400) for way in outs]),
)
