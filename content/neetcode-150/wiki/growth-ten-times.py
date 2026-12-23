"""What ten times as many items do to the number of steps, from 100 items to 1,000."""

from math import log2

from visuals import bars, column, still

COSTS = {
    "O(1)": lambda n: 1,
    "O(log n)": log2,
    "O(n)": lambda n: n,
    "O(n log n)": lambda n: n * log2(n),
    "O(n²)": lambda n: n * n,
}
MARKS = {"O(1)": "done", "O(log n)": "done", "O(n²)": "bad"}
times = {name: round(cost(1000) / cost(100), 1) for name, cost in COSTS.items()}
assert list(times.values()) == [1, 1.5, 10, 15, 100]

still(
    "1,000 items in place of 100. O(2ⁿ) is not here: 100 items are already too many for it.",
    column(
        bars(*((name, by, f"× {by:g}", None, MARKS.get(name)) for name, by in times.items())),
        title="Ten times the items, how many times the steps?",
    ),
)
