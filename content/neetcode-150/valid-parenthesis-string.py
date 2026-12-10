"""Valid Parenthesis String: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["(*(*))"],
    ["**))"],
    ["*("],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["*"],
    ["("],
    [")"],
    [")("],
    ["(*)("],
    ["*" * 100],
    ["(" * 50 + ")" * 50],
    ["(" * 100],
    # Enough stars, but they come before what they would have to close.
    ["*" * 50 + "(" * 50],
    ["(" * 50 + "*" * 50],
]


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(s) <= 100 and all(c in "()*" for c in s)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Only the very last character makes these fail, after every choice for the stars.
    yield ["*" * 99 + "("]
    yield ["(*" * 49 + "(("]
    yield [
        "".join(rng.choice("(*") for _ in range(50))
        + "".join(rng.choice(")*") for _ in range(50))
    ]
    yield ["".join(rng.choice("()*") for _ in range(100))]
