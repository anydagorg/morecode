"""Two tables with keys and no number: who came to a class, and what was on offer."""

from visuals import column, records, still

CAME = [("2 Nov", "lettering", "Ana"), ("2 Nov", "lettering", "Ben"), ("3 Nov", "drawing", "Ana")]
OFFERS, SOLD = ["pen", "ink", "pad"], {"pen", "pad"}
missing = [name for name in OFFERS if name not in SOLD]
assert missing == ["ink"] and len(CAME) == 3

still(
    "No column to add up in either. You count the rows, or look for those with no sale.",
    column(
        records(["day", "class", "customer"], CAME),
        title="Who came to a class", note="A row for each visit. Three rows, so three visits.",
    ),
    column(
        records(
            ["day", "on offer"], [["5 Nov", name] for name in OFFERS],
            bad=[OFFERS.index(name) for name in missing], notes={i: "sold" if name in SOLD else "no sale" for i, name in enumerate(OFFERS)},
        ),
        title="What was on offer", note="That day has no sale of ink. Only this table shows it was on offer.",
    ),
)
