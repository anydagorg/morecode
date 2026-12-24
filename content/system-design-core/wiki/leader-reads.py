"""Three questions for the same list: the top, one place, and who is near it."""

from visuals import column, records, still

COLS = ["Place", "Player", "Points"]
KOFI = 3_600_000
near = [("Amara", 12_500), ("Nils", 12_500), ("Kofi", 12_500), ("Lars", 12_499), ("Mina", 12_499)]
around = [(f"{KOFI - 2 + i:,}", name, f"{points:,}") for i, (name, points) in enumerate(near)]
assert around[2][:2] == ("3,600,000", "Kofi")

still(
    "The list is always in order, so each answer is one short read.",
    column(
        records(COLS, [("1", "Lucia", "88,400"), ("2", "Ravi", "87,950"), ("3", "Mei", "86,100"), ("…", "…", "…"), ("10", "Tomás", "81,700")]),
        title="The top 10", note="Read ten entries from the top.",
    ),
    column(
        records(COLS, around, now=2),
        title="My place, and who is near me", note="Ask for Kofi's place first. Then read from two above it to two below.",
    ),
)
