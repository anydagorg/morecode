"""Cheapest Flights Within K Stops: the inputs of its cases (scripts/content/build_cases.py)."""

_ROUTES = [[0, 1, 50], [1, 2, 50], [2, 3, 50], [0, 3, 400], [0, 2, 200]]

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [4, _ROUTES, 0, 3, 1],
    [4, _ROUTES, 0, 3, 2],
    [3, [[0, 1, 20]], 0, 2, 2],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [2, [], 0, 1, 0],
    [2, [[0, 1, 10**4]], 0, 1, 1],
    [2, [[1, 0, 5]], 0, 1, 1],
    # Updating fares in place would chain both flights in one round.
    [3, [[0, 1, 1], [1, 2, 1]], 0, 2, 0],
    # The cheapest way into city 2 uses too many flights to continue from there.
    [5, [[0, 1, 1], [1, 2, 1], [0, 2, 10], [2, 3, 1], [3, 4, 1]], 0, 4, 2],
]


def valid(n, flights, src, dst, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= n <= 100 and len(flights) <= n * (n - 1) // 2):
        return False
    if not (0 <= src < n and 0 <= dst < n and 0 <= k < n and src != dst):
        return False
    if not all(len(f) == 3 for f in flights):
        return False
    if not all(
        0 <= a < n and 0 <= b < n and a != b and 1 <= p <= 10**4 for a, b, p in flights
    ):
        return False
    return len({(a, b) for a, b, _ in flights}) == len(flights)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    pairs = [(a, b) for a in range(100) for b in range(100) if a != b]
    flights = [[a, b, rng.randint(1, 10**4)] for a, b in rng.sample(pairs, 4950)]
    yield [100, flights, 0, 99, 3]
    # Every flight goes onwards, and a longer jump costs more than the hops it replaces, so each
    # extra stop that is allowed lowers the fare.
    onward = [[a, b, (b - a) ** 2] for a in range(100) for b in range(a + 1, 100)]
    rng.shuffle(onward)
    yield [100, onward, 0, 99, 98]
    yield [100, onward, 0, 99, 9]
