"""Evaluate Reverse Polish Notation: the inputs of its cases (scripts/content/build_cases.py)."""

OPERATORS = ("+", "-", "*", "/")
LOW, HIGH = -(2**31), 2**31 - 1


def apply(operator, a, b):
    """`a operator b` with division toward zero; None for a division by zero."""
    if operator == "+":
        return a + b
    if operator == "-":
        return a - b
    if operator == "*":
        return a * b
    if b == 0:
        return None
    quotient = abs(a) // abs(b)
    return quotient if (a < 0) == (b < 0) else -quotient


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [["3", "4", "+", "5", "*"]],
    [["20", "6", "/", "1", "-"]],
    [["-7", "2", "/", "10", "3", "-", "*"]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [["0"]],
    [["-200"]],
    [["200"]],
    # Truncation toward zero for each pair of signs, and for a quotient below one.
    [["7", "-3", "/"]],
    [["-7", "3", "/"]],
    [["-7", "-3", "/"]],
    [["1", "-2", "/"]],
    [["0", "-5", "/"]],
    # The order of the operands.
    [["2", "9", "-"]],
    # Near the 32-bit limits.
    [["200", "200", "*", "200", "*", "200", "*"]],
    [["-200", "200", "*", "200", "*", "200", "*"]],
    [["-128", "128", "*", "128", "*", "128", "*", "8", "*"]],
]


def valid(tokens) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not 1 <= len(tokens) <= 10**4:
        return False
    stack = []
    for token in tokens:
        if token in OPERATORS:
            if len(stack) < 2:
                return False
            b = stack.pop()
            value = apply(token, stack.pop(), b)
            if value is None or not LOW <= value <= HIGH:
                return False
            stack.append(value)
        else:
            try:
                value = int(token)
            except ValueError:
                return False
            if str(value) != token or not -200 <= value <= 200:
                return False
            stack.append(value)
    return len(stack) == 1


def expression(rng, numbers):
    """A random valid expression with `numbers` operands that stays in 32 bits."""
    tokens, stack, left = [], [], numbers
    while left or len(stack) > 1:
        if left and (len(stack) < 2 or rng.random() < 0.5):
            value = rng.randint(-200, 200)
            tokens.append(str(value))
            stack.append(value)
            left -= 1
            continue
        b = stack.pop()
        a = stack.pop()
        fits = [
            (op, value)
            for op in OPERATORS
            if (value := apply(op, a, b)) is not None and abs(value) <= 10**8
        ]
        # Subtraction fails only if both are huge; then one of them divides the other.
        op, value = rng.choice(fits)
        tokens.append(op)
        stack.append(value)
    return tokens


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    numbers = 5000
    yield [expression(rng, numbers)]
    # Every number first, so the stack is as deep as it gets.
    operands = [str(rng.randint(-200, 200)) for _ in range(numbers)]
    yield [operands + [rng.choice("+-") for _ in range(numbers - 1)]]
    # One long chain that nests to the left.
    chain = ["200"]
    for i in range(numbers - 1):
        chain += [str(rng.randint(1, 200)), "+-"[i % 2]]
    yield [chain]
