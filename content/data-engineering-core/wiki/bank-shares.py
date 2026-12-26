"""Two right answers for each person: a share that adds up, and all that they can use, which doesn't."""

from fractions import Fraction

from visuals import column, records, still

BALANCE = {"3308": 175, "6043": 325, "5120": 900}
HOLDERS = [("3308", "Ida", 1), ("6043", "Jonas", 1), ("5120", "Ida", 3), ("5120", "Jonas", 3), ("5120", "Noor", 3)]
for account in BALANCE:
    assert sum(Fraction(1, of) for a, _, of in HOLDERS if a == account) == 1
people = ["Ida", "Jonas", "Noor"]
share = {p: sum(BALANCE[a] * Fraction(1, of) for a, who, of in HOLDERS if who == p) for p in people}
uses = {p: sum(BALANCE[a] for a, who, _ in HOLDERS if who == p) for p in people}
assert share == {"Ida": 475, "Jonas": 625, "Noor": 300} and sum(share.values()) == 1_400
assert uses == {"Ida": 1_075, "Jonas": 1_225, "Noor": 900}

still(
    "With a third of account 5120 each, the shares add up to the €1,400. What each person can use has no sum.",
    column(records(["account", "holder", "share"], [[a, w, "all" if of == 1 else f"1 of {of}"] for a, w, of in HOLDERS], now=[2, 3, 4]), title="account_holders"),
    column(records(["holder", "share", "can use"], [[p, f"€{int(share[p])}", f"€{uses[p]:,}"] for p in people] + [["sum", "€1,400", "none"]], focus="share"), title="What each one holds"),
)
