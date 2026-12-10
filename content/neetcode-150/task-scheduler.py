"""Task Scheduler: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [["A", "A", "A", "B", "C"], 2],
    [["X", "Y", "X", "Y", "Z"], 1],
    [["Q", "Q", "Q"], 0],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [["A"], 0],
    [["A"], 100],
    [["A", "A"], 100],
    [list(string.ascii_uppercase), 100],
    [list(string.ascii_uppercase) * 2, 30],
    [["A", "A", "A", "B", "B", "B", "C", "C", "D", "E"], 2],
]


def valid(tasks, n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(tasks) <= 10**4
        and all(len(t) == 1 and t in string.ascii_uppercase for t in tasks)
        and 0 <= n <= 100
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    letters = string.ascii_uppercase
    random_tasks = [rng.choice(letters) for _ in range(10_000)]
    yield [random_tasks, 100]
    yield [random_tasks, 0]
    # One letter only: the longest schedule, almost all of it idle.
    yield [["A"] * 10_000, 100]
    # One letter far ahead of the rest.
    skewed = ["M"] * 5_000 + [rng.choice(letters) for _ in range(5_000)]
    rng.shuffle(skewed)
    yield [skewed, 25]
    # Every letter equally often.
    yield [list(letters) * 384, 26]
