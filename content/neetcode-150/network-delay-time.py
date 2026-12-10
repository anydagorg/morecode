"""Network Delay Time: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1]], 4, 1],
    [[[1, 2, 5], [3, 2, 1]], 3, 1],
    [[[2, 1, 7], [2, 3, 0]], 3, 2],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[1, 2, 0]], 2, 1],
    # Every link is free.
    [[[1, 2, 0], [2, 3, 0], [3, 1, 0]], 3, 3],
    # The direct link is slower than the long way round.
    [[[1, 4, 100], [1, 2, 1], [2, 3, 1], [3, 4, 1]], 4, 1],
    # The longest possible shortest path.
    [[[i, i + 1, 100] for i in range(1, 100)], 100, 1],
    # The only link points the wrong way.
    [[[2, 1, 3]], 2, 1],
]


def valid(times, n, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= k <= n <= 100 and 1 <= len(times) <= 6000):
        return False
    if not all(len(t) == 3 for t in times):
        return False
    if not all(
        1 <= u <= n and 1 <= v <= n and u != v and 0 <= w <= 100 for u, v, w in times
    ):
        return False
    return len({(u, v) for u, v, _ in times}) == len(times)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    pairs = [(u, v) for u in range(1, 101) for v in range(1, 101) if u != v]
    yield [[[u, v, rng.randint(0, 100)] for u, v in rng.sample(pairs, 6000)], 100, 37]
    # Short hops are cheap and long jumps are dear, so many tentative times are improved.
    forward = [(u, v) for u, v in pairs if u < v]
    rng.shuffle(forward)
    forward.sort(key=lambda p: p[1] - p[0] != 1)
    links = [[u, v, 1 if v - u == 1 else min(100, v - u + 1)] for u, v in forward]
    rng.shuffle(links)
    yield [links, 100, 1]
    # One machine has no incoming link.
    reachable = [p for p in pairs if p[1] != 100]
    yield [
        [[u, v, rng.randint(1, 100)] for u, v in rng.sample(reachable, 6000)],
        100,
        1,
    ]
