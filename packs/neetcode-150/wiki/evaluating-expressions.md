+++
title = "Evaluating expressions"
topics = ["Stack"]
order = 3
problems = ["evaluate-reverse-polish-notation"]
+++

Numbers wait on a stack until an operator needs them. It takes the last two, and its result waits in
their place.

![Working out a formula in which each operator comes after its two numbers](visuals/postfix.json)

A result is a number like any other, so a later operator can take it. That is how a formula inside a
formula works without any extra care.

## Use it when

- The operators come after their numbers. This is called *postfix*, or Reverse Polish notation.
- Parts of a formula lie inside others, and the inner ones must be worked out first.

To check only that the brackets fit, see [Matching pairs](wiki:stack-matching-pairs).

## Template

A dictionary of functions takes the place of a row of `if`s. A new operator is then one more line.

```python
from operator import add, mul, sub


def divide(a: int, b: int) -> int:
    """Towards 0, as most languages do. `a // b` rounds down."""
    size = abs(a) // abs(b)
    return size if (a < 0) == (b < 0) else -size


def evaluate(tokens: list[str]) -> int:
    work = {"+": add, "-": sub, "*": mul, "/": divide}
    stack = []
    for token in tokens:
        if token in work:
            b = stack.pop()  # the second number is on top
            a = stack.pop()
            stack.append(work[token](a, b))
        else:
            stack.append(int(token))
    return stack.pop()
```

The formula of the animation:

```python example
evaluate("6 1 8 - 2 / *".split())  # -18: 6 × ((1 - 8) / 2)
```

## Formulas as people write them

In `2 + 3 * 4`, the `+` can't be worked out when you read it, because the `*` has to go first. So
operators wait too, on a second stack:

- A new operator first works out those on the top that go before it, or have the same rank. Then it
  waits itself. The same rank counts, because `8 - 3 - 2` goes from left to right.
- `(` waits, and nothing under it may be worked out until it is closed.
- `)` works out everything down to its `(`, and takes that off.
- At the end, work out what is left.

## Cost

**O(n) time**: each token goes on once and comes off once. O(n) space, when all the numbers come
before the operators.

## Common mistakes

- Swapping the two numbers. The first one off the stack is the **second** one of the formula. With
  `+` and `*` you won't notice, with `-` and `/` you will.
- `a // b` for a negative result. In the animation, `-7 // 2` would give -4.
- Testing for a number with `token.isdigit()`. It says no to `-7`. Test for the operators.
