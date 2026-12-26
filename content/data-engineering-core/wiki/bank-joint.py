"""Three accounts with €1,400, and what happens to the sum when each is joined to its holders."""

from visuals import column, records, still

BALANCE = {"3308": 175, "6043": 325, "5120": 900}
HOLDERS = [("3308", "Ida"), ("6043", "Jonas"), ("5120", "Ida"), ("5120", "Jonas"), ("5120", "Noor")]
joined = [(who, account, BALANCE[account]) for account, who in HOLDERS]
assert sum(BALANCE.values()) == 1_400 and sum(n for *_, n in joined) == 3_200
assert 3_200 - 1_400 == 2 * 900

still(
    "Account 5120 pays the rent of three people. Joined to them it counts three times: €1,800 too much.",
    column(records(["account", "balance"], [[a, f"€{n}"] for a, n in BALANCE.items()] + [["sum", "€1,400"]], done=3), title="The accounts"),
    column(records(["holder", "account", "balance"], [[w, a, f"€{n}"] for w, a, n in joined] + [["sum", "", "€3,200"]], now=[2, 3, 4]), title="Joined to their holders"),
)
