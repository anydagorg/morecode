+++
title = "Digits and powers"
topics = ["Math & Geometry"]
order = 2
problems = ["happy-number", "plus-one", "powx-n", "multiply-strings", "reverse-integer"]
+++

A large number is a row of small parts, its digits or its bits. Work on one part at a time, and even
an exponent of a billion takes only 30 rounds.

![3 to the power 11, from the powers 1, 2 and 8](visuals/squaring.json)

## Why squaring is fast

![Three multiplications by 3, beside three squarings](visuals/math-add-or-double.json)

The powers 1, 2, 4, 8 and so on cost one multiplication each. Every exponent is a sum of some of
them, and the remainder by 2 says which. That takes **O(log n) multiplications** for an exponent
`n`.

## The example in code

```python example
def power(base: int, exponent: int) -> int:
    """`base` to the power `exponent`, which is not negative."""
    square, result = base, 1
    while exponent:
        if exponent % 2:  # this power is part of the sum
            result *= square
        square *= square  # the exponent doubles
        exponent //= 2
    return result


power(3, 11)  # 177147: 3 × 9 × 6561
```

## Use it when

- The digits of a number are added, turned around or compared.
- A number comes as text or as a list, because it would be too large for other languages.
- Something is repeated a huge number of times, and doing it twice can be made into one step.

> **More detail.**
>
> It also helps when a rule turns a number into the next one, for ever. Keep the numbers you have
> seen in a [set](wiki:look-up-what-you-need): one that comes again means a loop.

## Template

`digits` takes a number apart. `multiply` first adds up every column, then carries once.

```python
def digits(n: int) -> list[int]:
    """The digits of `n`, the ones first; `n` is not negative."""
    found = []
    while n:
        n, digit = divmod(n, 10)
        found.append(digit)
    return found or [0]


def multiply(a: str, b: str) -> str:
    """The product of two numbers given as text."""
    columns = [0] * (len(a) + len(b))  # the ones first
    for i, x in enumerate(reversed(a)):
        for j, y in enumerate(reversed(b)):
            columns[i + j] += int(x) * int(y)
    for i in range(len(columns) - 1):
        columns[i + 1] += columns[i] // 10  # carry
        columns[i] %= 10
    return "".join(map(str, reversed(columns))).lstrip("0") or "0"
```

![47 times 36 on paper, each product in its column](visuals/where-products-land.json)

The numbers of the drawing:

```python example
multiply("47", "36")  # "1692"
```

> **More detail.**
>
> A walk over the digits takes O(log n) for a number `n`. `multiply` takes O(n × m) for numbers of n
> and m digits.
>
> **To add 1 to a list of digits**, go from the last one. A 9 becomes 0 and the next one is raised. Any
> other digit is raised and you are done. If you run off the front, put a 1 there.

## Common mistakes

![The half of a power worked out twice, beside a half that is kept](visuals/math-half-twice.json)

- Multiplying `exponent` times. For a billion that never ends in time.
- Forgetting a negative exponent. Use `1 / x` and the exponent without its sign.
- A loop `while n` for the number 0: it gives no digits at all.
- Turning a number around and not looking at the limit, when the answer must fit in 32 bits.

> **More detail.**
>
> For 32 bits, compare the answer with `2**31 - 1`, and with `2**31` for a negative one.
