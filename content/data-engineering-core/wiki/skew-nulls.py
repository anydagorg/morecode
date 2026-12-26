"""NULL keys match nothing: an inner join can drop them first, a left join can't."""

from visuals import column, records, still

CLICKS = [("Ana", "pen"), (None, "pad"), ("Ben", "ink"), (None, "pen"), ("Cleo", "pad")]
PROFILES = {"Ana": "DE", "Ben": "FR", "Cleo": "IT"}


def join(clicks, left=False):
    """SQL's equality join: a NULL equals nothing."""
    out = []
    for who, what in clicks:
        if who is not None and who in PROFILES:
            out.append((who, what, PROFILES[who]))
        elif left:
            out.append((who, what, None))
    return out


known = [row for row in CLICKS if row[0] is not None]
empty = [(who, what, None) for who, what in CLICKS if who is None]
assert join(CLICKS) == join(known) and len(join(CLICKS)) == 3
assert len(join(CLICKS, left=True)) == 5 and len(join(known, left=True)) == 3
assert sorted(join(known, left=True) + empty, key=str) == sorted(join(CLICKS, left=True), key=str)


def shown(rows):
    return [[f"{who or 'NULL'} {what}", city or "—"] for who, what, city in rows]


still(
    "Five clicks, two by visitors who aren't signed in, so their customer is NULL. Profiles give a country.",
    column(records(["click", "country"], shown(join(CLICKS))), title="Inner join", note="The same 3 rows, NULLs dropped or not."),
    column(records(["click", "country"], shown(join(known, left=True)) + [["NULL pad", "lost"], ["NULL pen", "lost"]], bad=[3, 4]), title="Left, dropped", note="2 of 5 rows are lost. Wrong."),
    column(records(["click", "country"], shown(join(known, left=True) + empty), done=[3, 4]), title="Left, set aside", note="Join the rest, then add the 2 back."),
)
