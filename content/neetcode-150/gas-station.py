"""Gas Station: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[3, 1, 6, 2], [4, 2, 3, 2]],
    [[2, 2, 2], [3, 1, 3]],
    [[5], [5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0], [1]],
    [[0], [0]],
    [[10**4], [0]],
    # The only start is the last pump.
    [[0, 0, 0, 9], [3, 3, 3, 0]],
    # The only start is the first pump, with an empty tank at the end of the lap.
    [[4, 0, 0, 0], [1, 1, 1, 1]],
    # Enough fuel to leave the first pump, but not enough in total.
    [[10**4, 0, 0], [0, 10**4, 1]],
]


def _starts(gas, cost) -> int:
    """How many pumps can complete a lap, found with a sliding minimum of the running totals."""
    n = len(gas)
    totals = [0]
    for i in range(2 * n):
        totals.append(totals[-1] + gas[i % n] - cost[i % n])
    window: list[int] = []
    head = count = 0
    for i in range(1, 2 * n):
        while len(window) > head and totals[window[-1]] >= totals[i]:
            window.pop()
        window.append(i)
        start = i - n
        if start >= 0:
            while window[head] <= start:
                head += 1
            count += totals[window[head]] >= totals[start]
    return count


def valid(gas, cost) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(gas) == len(cost) <= 10**5
        and all(0 <= x <= 10**4 for x in gas + cost)
        and _starts(gas, cost) <= 1
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 8_000
    # Every start but the last pump gets almost the whole way before running short.
    yield [[1] * (n - 2) + [0, 9], [1] * (n - 2) + [9, 0]]
    # The same road with one unit too little: no start works.
    yield [[1] * (n - 2) + [0, 8], [1] * (n - 2) + [9, 0]]
    # Random pumps whose totals match: shift the balance so that one start remains.
    gas = [rng.randint(0, 10**4) for _ in range(n)]
    cost = gas[:]
    rng.shuffle(cost)
    low = running = 0
    start = 0
    for i in range(n):
        running += gas[i] - cost[i]
        if running < low:
            low, start = running, i + 1
    # Take one unit from the leg before the start, so the totals favour a single pump.
    before = (start - 1) % n
    if cost[before] > 0:
        cost[before] -= 1
    yield [gas, cost]
