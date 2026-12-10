"""Reconstruct Itinerary: the inputs of its cases (scripts/content/build_cases.py)."""

from itertools import pairwise

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[["LIS", "FCO"], ["JFK", "LIS"], ["FCO", "ATH"]]],
    [[["JFK", "ORD"], ["JFK", "BOS"], ["BOS", "JFK"], ["ORD", "DEN"]]],
    [[["JFK", "AMS"], ["JFK", "NRT"], ["NRT", "JFK"]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[["JFK", "AAA"]]],
    # The same ticket several times.
    [[["JFK", "ABC"], ["ABC", "JFK"], ["JFK", "ABC"], ["ABC", "JFK"], ["JFK", "ABC"]]],
    # Codes that differ only in their last letter.
    [[["JFK", "AAC"], ["JFK", "AAB"], ["AAB", "JFK"]]],
    # A dead end that is only reachable after a detour from the middle of the route.
    [[["JFK", "BBB"], ["BBB", "AAA"], ["BBB", "CCC"], ["CCC", "BBB"]]],
]


def valid(tickets) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not 1 <= len(tickets) <= 300:
        return False
    for ticket in tickets:
        if len(ticket) != 2 or ticket[0] == ticket[1]:
            return False
        if not all(
            len(c) == 3 and c.isascii() and c.isalpha() and c.isupper() for c in ticket
        ):
            return False
    # Guarantee: some route from JFK uses every ticket (an Eulerian path starting there).
    flights = {}
    balance = {}
    for origin, destination in tickets:
        flights.setdefault(origin, []).append(destination)
        balance[origin] = balance.get(origin, 0) + 1
        balance[destination] = balance.get(destination, 0) - 1
    uneven = sorted(v for v in balance.values() if v)
    if uneven and (uneven != [-1, 1] or balance.get("JFK") != 1):
        return False
    stack, used = ["JFK"], 0
    while stack:
        if flights.get(stack[-1]):
            stack.append(flights[stack[-1]].pop())
            used += 1
        else:
            stack.pop()
    return used == len(tickets)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

    def walk(codes, length):
        route = ["JFK"]
        for _ in range(length):
            route.append(rng.choice([c for c in codes if c != route[-1]]))
        tickets = [[a, b] for a, b in pairwise(route)]
        rng.shuffle(tickets)
        return tickets

    def codes(count):
        names = set()
        while len(names) < count:
            names.add("".join(rng.choice(letters) for _ in range(3)))
        return ["JFK"] + sorted(names - {"JFK"})

    # Few airports, many repeated routes; then many airports.
    yield [walk(codes(5), 300)]
    yield [walk(codes(120), 300)]
    # A long loop through JFK, whose alphabetically smallest ticket is a dead end.
    loop = ["JFK"] + codes(299)[1:299] + ["JFK"]
    tickets = [[a, b] for a, b in pairwise(loop)] + [["JFK", "AAA"]]
    rng.shuffle(tickets)
    yield [tickets]
