"""A transfer between two shards: the second half fails, and the saga refunds the first."""

from visuals import at, go, scene, step

SENT = 30
before = {"a": 100, "b": 20}
taken = {"a": before["a"] - SENT, "b": before["b"]}
refunded = {"a": taken["a"] + SENT, "b": taken["b"]}
assert sum(taken.values()) == sum(before.values()) - SENT
assert refunded == before and sum(refunded.values()) == 120

s = scene(wide=(680, 262), narrow=(340, 366))
s.part("app", "server", (120, 126), (170, 40), name="Server")
s.part("a", "database", at(430, 54, value=(100, 0), badge=(190, 0)), at(76, 226, value=(0, 92), badge=(0, 122)), name="Shard 1", note="user A")
s.part("b", "database", at(430, 180, value=(100, 0), badge=(190, 0)), at(264, 226, value=(0, 92), badge=(0, 122)), name="Shard 2", note="user B")
s.wire("one", "app", "a", shift=-10, bend=290, narrow={"shift": -16, "bend": 142})
s.wire("two", "app", "b", shift=10, bend=290, narrow={"shift": 16, "bend": 142})


def money(of, **marks):
    return {who: (f"${n}", marks[who]) if who in marks else f"${n}" for who, n in of.items()}


step("User A sends **$30** to user B. They live on two shards.", s.draw(values=money(before)))
step(
    "First, shard 1 takes $30 from A.",
    s.draw(now="one", values=money(taken, a="now"), badges={"a": ("done", "done")}, moves=[go("one", tag="-$30")]),
)
step(
    "Then shard 2 should add $30 to B, and it **fails**.",
    s.draw(bad="two", values=money(taken), badges={"b": ("failed", "bad")}, moves=[go("two", tag="+$30")]),
)
step(
    "For a moment $30 is missing: A has $70 and B still has $20.",
    s.draw(values=money(taken, a="bad"), badges={"a": ("$30 missing", "bad")}),
)
step(
    "The saga undoes step 1: it **refunds A**. No lock held both shards.",
    s.draw(now="one", values=money(refunded, a="done"), badges={"a": ("refunded", "done")}, moves=[go("one", tag="+$30")]),
)
