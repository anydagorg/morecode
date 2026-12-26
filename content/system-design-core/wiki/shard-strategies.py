"""Range, hash and directory sharding, with the same three users."""

from zlib import crc32

from visuals import at, go, scene, step

USERS = [15, 42, 87]
s = scene(wide=(680, 292), narrow=(340, 428))
s.part("app", "server", (56, 138), at(170, 36, 0.86, beside=True), name="Server")
s.part("rule", "block", at(238, 138, size=(156, 68), badge=(0, -52)), at(170, 134, size=(200, 64), badge=(60, -44)), name="Which shard?")
s.wire("ask", "app", "rule")
for n in range(1, 5):
    y, x = 36 + (n - 1) * 73, 46 + (n - 1) * 83
    s.part(f"s{n}", "database", at(470, y, 0.8, beside=True, value=(142, 0)), at(x, 300, 0.86, value=(0, 74)), name=f"Shard {n}")
    s.wire(
        f"to{n}", "rule", f"s{n}",
        points=[(320, 138 + (n - 2.5) * 12), (441, y)],
        narrow={"points": [(170 + (n - 2.5) * 40, 170), (x, 265)]},
    )


def held(where):
    """What each shard holds, from the shard of each user."""
    found = {}
    for user, n in where.items():
        found.setdefault(f"s{n}", []).append(str(user))
    return {shard: " ".join(users) for shard, users in found.items()}


by_range = {user: (user - 1) // 1_000_000 + 1 for user in USERS}
assert set(by_range.values()) == {1}
assert {(user - 1) // 1_000_000 + 1 for user in (500_000, 600_000)} == {1}
by_hash = {user: crc32(str(user).encode()) % 4 + 1 for user in USERS}
assert len(set(by_hash.values())) == 3, by_hash
directory = {15: 1, 42: 1, 87: 4}
moved = directory | {15: 3}

step(
    "**Range**: shard 1 has IDs 1 to 1M, so users 15, 42 and 87 share it.",
    s.draw(now="to1", values={"rule": "by ID range"} | held(by_range), moves=[go("to1", tag="15, 42, 87")]),
)
step(
    "A search for IDs 500K to 600K asks **one shard**. But one shard can get busy.",
    s.draw(now="to1", values={"rule": "by ID range"} | held(by_range), moves=[go("ask", "to1", tag="500K–600K")]),
)
step(
    "**Hash**: `hash(user_id) % 4` spreads the same three users out.",
    s.draw(
        now=[f"to{n}" for n in by_hash.values()],
        values={"rule": "hash % 4"} | held(by_hash),
        moves=[go(f"to{n}", tag=str(user)) for user, n in by_hash.items()],
    ),
)
step(
    "**Directory**: a table says where each user is. User 87 is on shard 4.",
    s.draw(now=["ask", "to4"], values={"rule": "user_to_shard"} | held(directory), moves=[go("ask", "to4", tag="user 87?")]),
)
step(
    "User 15 is noisy. One edit in the table gives them **a shard alone**.",
    s.draw(now="to3", values={"rule": "user_to_shard"} | held(moved), moves=[go("-to1", "to3", tag="user 15")]),
)
step(
    "If the directory fails, all stops. **Hash** is the usual choice.",
    s.draw(
        bad=["ask", "rule"], values={"rule": "user_to_shard"} | held(moved),
        badges={"rule": ("down", "bad")}, moves=[go("ask", tag="user 87?")],
    ),
)
