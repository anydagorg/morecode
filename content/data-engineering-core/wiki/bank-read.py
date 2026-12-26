"""Entries and balances read 20 seconds apart don't agree. Read in one transaction, they do."""

from visuals import records, step

BEFORE, PAID = 325, 60
AFTER = BEFORE - PAID
assert AFTER == 265 and BEFORE - AFTER == PAID


def table(bank, entries, balance, **marks):
    return records(["account 6043", "in the bank", "we read"], [["its entries", f"€{bank}", entries], ["its balance", f"€{bank}", balance]], **marks)


step("00:40:00. The load reads the **entries** of Jonas's account. Added up, they make €325.", table(BEFORE, "€325", "…", now=0))
step("00:40:10. Jonas **pays €60**. In the bank, the entry and the balance change together.", table(AFTER, "€325", "…"))
step("00:40:20. Now the load reads the **balance**: €265. We are €60 apart, and nobody made a mistake.", table(AFTER, "€325", "€265", now=1))
step("So do both reads in **one transaction**, which sees the bank as it was at 00:40:00.", table(AFTER, "€325", "€325", now=[0, 1]))
step("Our two numbers **belong to the same moment**. The €60 come with the next load.", table(AFTER, "€325", "€325", done=[0, 1]))
