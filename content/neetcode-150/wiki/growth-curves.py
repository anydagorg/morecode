"""How fast the everyday costs grow, for up to 12 items."""

from math import log2

from visuals import column, curves, still

COSTS = {
    "O(2ⁿ)": lambda n: 2**n,
    "O(n²)": lambda n: n * n,
    "O(n log n)": lambda n: n * log2(n),
    "O(n)": lambda n: n,
    "O(log n)": log2,
    "O(1)": lambda n: 1,
}
assert COSTS["O(n²)"](10) == 100 and 2**6 < 100 < 2**7

still(
    "10 items take 100 steps with O(n²). With O(2ⁿ) it is over 100 steps for 7 items.",
    column(
        curves(
            ("items", 12),
            ("steps", 100),
            COSTS,
            begin=1,
            bad=["O(2ⁿ)", "O(n²)"],
            done=["O(log n)", "O(1)"],
        )
    ),
)
