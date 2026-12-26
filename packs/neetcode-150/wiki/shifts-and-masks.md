+++
title = "Shifts and masks"
topics = ["Bit Manipulation"]
order = 2
problems = ["number-of-1-bits", "counting-bits", "reverse-bits"]
+++

A **shift** moves all the bits: `x >> 1` by one place towards the ones. A **mask** is a second
number that says which bits to keep. With the two you can get at any bit.

![Counting the ones of 44 by taking away the lowest one each time](visuals/lowest-one.json)

## Why one round clears one 1

![44 and 43 are the same before the lowest 1, and opposite from there on](visuals/bits-cut-at-lowest.json)

The mask is `x - 1`, and it clears the lowest 1 and nothing else. So there is one round for each 1,
at most 32 for a number of 32 bits: **O(1) time** and O(1) space.

## The example in code

```python example
def count_ones(x: int) -> int:
    """How many ones `x` has in bits; `x` is not negative."""
    count = 0
    while x:
        x &= x - 1  # clears the lowest 1
        count += 1
    return count


count_ones(44)  # 3: 32 + 8 + 4
```

## Use it when

- The question is about single bits: how many, in what order, is this one set?
- A number must be a power of two: it has a single 1, so `x & (x - 1)` is 0.
- You need all the [subsets](wiki:subsets) of a few items.

> **More detail.**
>
> For the subsets, count from 0 to `2**n - 1`, and let bit `i` say whether item `i` is in.

## Template

`turn_around` takes the lowest bit off `x` and puts it at the end of the result. `ones_up_to` builds
on answers it already has: `x >> 1` is `x` without its last bit.

```python
def turn_around(x: int, width: int = 32) -> int:
    """The last `width` bits of `x` in the opposite order."""
    result = 0
    for _ in range(width):
        result = result << 1 | x & 1  # make room, then put in the lowest bit
        x >>= 1
    return result


def ones_up_to(n: int) -> list[int]:
    """How many ones each number from 0 to n has in bits."""
    ones = [0] * (n + 1)
    for x in range(1, n + 1):
        ones[x] = ones[x >> 1] + (x & 1)
    return ones
```

> **More detail.**
>
> `x >> 1` is a smaller number than `x`, so its ones are counted by then. That is [dynamic
> programming](wiki:fill-a-table) on bits. `ones_up_to` takes O(n) for all the numbers together.
>
> `turn_around` always takes one round for each place of the width. The loop of the animation is fast
> when there are few ones.

## Common mistakes

![Six bits turned around, stopped too early and through the whole width](visuals/bits-zeros-move-too.json)

- Shifting a negative number until it is 0. It never is: apply a mask first.
- `x & 1 << i` gives 0 or `1 << i`, not 0 or 1. Use `x >> i & 1` for the bit itself.
- Counting bit 1 as the lowest. The lowest is bit 0, and is worth 1.
