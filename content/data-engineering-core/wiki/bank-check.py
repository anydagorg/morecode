"""€20 too much in all: the check goes down from the total to one missing entry."""

from visuals import records, step

CURRENT, SAVINGS, LOANS = 500_000, 240_000, 60_000
assert CURRENT + SAVINGS + LOANS == 800_000
OURS, CORE = [-12, -8, 50], [-12, -20, -8, 50]  # the entries of account 4417 that day
assert sum(OURS) - sum(CORE) == 20 and set(CORE) - set(OURS) == {-20}
ROWS = [["in all", "1", "€20"], ["by kind", "3", "current: €20"], ["by account", "500,000", "4417: €20"], ["by entry", len(CORE), "one missing"]]


def table(n, **marks):
    return records(["compared", "number", "gap"], ROWS[:n] + [["…"] * 3] * (4 - n), **marks)


step("Tuesday's balances are ready. Added up, they are **€20 more** than the core system says.", table(1, now=0))
step("By kind: savings and loans agree to the cent. The €20 are among the **current accounts**.", table(2, now=1))
step("By account: of 500,000 current accounts all but **one** agree. It is number 4417.", table(3, now=2))
step("Its entries that day: the core system has 4 and we have 3. A **card payment of €20** was not loaded.", table(4, now=3))
step("Load that entry, build Tuesday again, compare again. Then **all levels** agree.", records(["compared", "number", "gap"], [[a, b, "none"] for a, b, _ in ROWS], done=[0, 1, 2, 3]))
