"""Even keys, uneven load: one famous account keeps one shard busy, and two ways out."""

from visuals import at, go, scene, step

N = 6
s = scene(wide=(680, 300), narrow=(340, 316))
s.part("router", "block", at(340, 104, size=(620, 60)), at(170, 106, size=(320, 60)), name="Router")
for i in range(N):
    x, nx = 90 + i * 100, 30 + i * 56
    s.part(f"p{i}", "person", at(x, 24, 0.5), at(nx, 24, 0.5))
    s.wire(f"in{i}", f"p{i}", "router", points=[(x, 46), (x, 72)], narrow={"points": [(nx, 46), (nx, 74)]})
for n in range(1, 6):
    x, nx = 60 + (n - 1) * 140, 38 + (n - 1) * 66
    aside = -14 if n == 5 else 0
    s.part(
        f"s{n}", "database", at(x, 206, 0.86, value=(0, 72), badge=(0, 72)),
        at(nx, 214, 0.86, value=(aside, 74), badge=(0, 74)), name=f"Shard {n}",
    )
    s.wire(f"to{n}", "router", f"s{n}", points=[(x, 136), (x, 171)], narrow={"points": [(nx, 138), (nx, 179)]})
people = [f"in{i}" for i in range(N)]

step(
    "Profiles are spread by `user_id`. User 42's few visitors go to shard 1.",
    s.draw(now=["in0", "to1"], values={"router": "hash(user_id)"}, moves=[go("in0", "to1", tag="user 42")]),
)
step(
    "Everyone opens **Taylor Swift**. It all lands on shard 2.",
    s.draw(
        bad=[*people, "to2", "s2"], values={"router": "hash(user_id)"},
        badges={"s2": ("1000x", "bad")}, moves=[go(w, "to2") for w in people],
    ),
)
step(
    "Fix 1: a lookup table sends this one account to **its own shard**.",
    s.draw(
        now=[*people, "to5"], values={"router": "lookup table", "s5": "Taylor"},
        moves=[go(w, "to5") for w in people],
    ),
)
step(
    "Fix 2: a **date in the key** spreads the load. Even keys are not enough.",
    s.draw(
        now=["to1", "to3", "to4"], values={"router": "user_id + date", "s1": "Mon", "s3": "Tue", "s4": "Wed"},
        moves=[go("to1", tag="Mon"), go("to3", tag="Tue"), go("to4", tag="Wed")],
    ),
)
