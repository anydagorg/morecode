"""Tuesday's four entries that touch account 3308, and the balances they lead to."""

from functools import reduce

from visuals import column, records, still

ENTRIES = [("71", "3308", -300), ("72", "5120", 300), ("73", "3308", -25), ("74", "fees", 25)]
assert sum(ENTRIES[i][2] for i in (0, 1)) == 0 and sum(ENTRIES[i][2] for i in (2, 3)) == 0
MONDAY = {"3308": 500, "5120": 600}
tuesday = {a: m + sum(n for _, b, n in ENTRIES if a == b) for a, m in MONDAY.items()}
assert tuesday == {"3308": 175, "5120": 900}
# What the page says of floating point: ten times 0.10, one after the other.
assert reduce(lambda a, b: a + b, [0.1] * 10) == 0.9999999999999999


def euros(n):
    return f"{'−' if n < 0 else '+'}€{abs(n)}"


still(
    "Ida pays €300 of rent into a joint account, and a fee of €25. Each time two entries add up to zero.",
    column(records(["entry", "account", "amount"], [[e, a, euros(n)] for e, a, n in ENTRIES], now=[0, 1]), title="entries, on Tuesday"),
    column(records(["account", "Mon", "Tue"], [[a, f"€{MONDAY[a]}", f"€{tuesday[a]}"] for a in MONDAY], focus="Tue"), title="daily_balances"),
)
