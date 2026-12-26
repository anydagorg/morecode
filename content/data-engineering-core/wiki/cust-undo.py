"""Card 880 is joined to the wrong person, and taken away again. No purchase is touched."""

from visuals import records, step

SPENT = {"5521": 64, "640": 31, "5790": 20, "880": 59}
LINKS = [("5521", 40, 14, None), ("640", 40, 14, None), ("5790", 41, 14, None), ("880", 42, 15, 16), ("880", 40, 16, 18), ("880", 41, 18, None)]


def spent(customer, day):
    """What a customer has bought, by the links as they were on that day."""
    return sum(SPENT[r] for r, c, on, off in LINKS if c == customer and on <= day and (off is None or off > day))


assert (spent(40, 15), spent(40, 17), spent(40, 18)) == (95, 154, 95)
assert (spent(41, 17), spent(41, 18)) == (20, 79)
assert spent(40, 17) + spent(41, 17) == spent(40, 18) + spent(41, 18) == 174


def table(day, last, **marks):
    rows = []
    for record, customer, on, off in LINKS[:last]:
        ended = off is not None and off <= day
        rows.append([record, f"€{SPENT[record]}", customer, f"{on} Dec", f"{off} Dec" if ended else "now"])
    return records(["record", "spent", "is", "from", "to"], rows + [["…"] * 5] * (6 - last), **marks)


step("Vera is customer 40, Viktor is 41, and card 880 of “V. Berg” is still **somebody else**, 42.", table(15, 4, now=3))
step("On 16 December someone looks at it and decides: **that is Vera**. Her total is €95 + €59 = €154.", table(16, 5, now=4))
step("On the 18th Viktor writes to the help desk, ticket T-702. The card is his, so **the link ends**.", table(18, 5, now=4))
step("A new link begins. The receipts haven't changed: they say **card 880**, as before.", table(18, 6, now=5))
step("Vera has €95 again, and Viktor €20 + €59 = €79. The table still says **what we believed on the 17th**.", table(18, 6, done=[0, 1, 2, 5]))
