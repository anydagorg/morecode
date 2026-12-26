"""Four checks of a night's snapshot, on a night when one shop is missing."""

from visuals import column, records, still

PLACES, PRODUCTS = 403, 5_000
expected, found = PLACES * PRODUCTS, (PLACES - 1) * PRODUCTS
assert (expected, found, expected - found) == (2_015_000, 2_010_000, 5_000)

still(
    "A night when three checks pass and one doesn't: 5,000 rows are missing, exactly one place.",
    column(
        records(
            ["check", "should be", "is"],
            [["rows", f"{expected:,}", f"{found:,}"], ["below zero", "0", "0"], ["transfers", "add up to 0", "0"], ["came twice", "0", "0"]],
            now=0, done=[1, 2, 3],
        )
    ),
)
