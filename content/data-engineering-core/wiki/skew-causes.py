"""Three ways a key gets far more rows than the rest."""

from visuals import column, records, still

CLICKS, CUSTOMERS, RESELLER = 100 * 86_400 * 365, 2_000_000, 0.22
usual = CLICKS * (1 - RESELLER) / CUSTOMERS
assert round(usual, -2) == 1_200 and round(CLICKS * RESELLER / 1e6) == 694


def side(rows, title, note):
    heavy = [i for i, (_, key) in enumerate(rows) if [k for _, k in rows].count(key) > 1]
    return column(records(["clicked", "key"], rows, now=heavy), title=title, note=note)


still(
    "Rows with the same key go to one task. A usual customer has 1,200 clicks a year, and some keys have millions.",
    side([["Ana", "Ana"], ["reseller", "reseller"], ["reseller", "reseller"], ["reseller", "reseller"]], "A huge customer", "The reseller: 694 million clicks."),
    side([["Ana", "Ana"], ["visitor", "NULL"], ["visitor", "NULL"], ["visitor", "NULL"]], "No value", "Not signed in, so no customer."),
    side([["Ana", "Ana"], ["guest", "-1"], ["guest", "-1"], ["guest", "-1"]], "A default value", "Every guest is stored as -1."),
)
