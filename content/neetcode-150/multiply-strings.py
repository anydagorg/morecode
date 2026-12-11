"""Multiply Strings: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["41", "27"],
    ["999", "999"],
    ["5021", "0"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["0", "0"],
    ["0", "7"],
    ["1", "1"],
    ["1", "9" * 200],
    ["1000", "100000"],
]


def valid(num1, num2) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return all(
        1 <= len(s) <= 200 and s.isascii() and s.isdigit() and (s == "0" or s[0] != "0")
        for s in (num1, num2)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def number(length):
        return rng.choice("123456789") + "".join(
            rng.choice("0123456789") for _ in range(length - 1)
        )

    yield ["9" * 200, "9" * 200]
    yield [number(200), number(200)]
    yield ["1" + "0" * 199, number(200)]
    yield [number(200), number(3)]
