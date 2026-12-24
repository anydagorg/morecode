+++
title = "XOR"
topics = ["Bit Manipulation"]
order = 1
problems = ["single-number", "missing-number", "sum-of-two-integers"]
+++

XOR, written `^`, flips bits: where the second number has a 1, the bit of the first changes. Flip
the same bits twice and you are back where you were, so pairs cancel out.

![Finding the one number that comes only once](visuals/pairs-cancel.json)

## Why pairs cancel in any order

![The ones in each column, with a pair and without it](visuals/bits-pair-adds-two.json)

The result only says whether a column has an odd or an even number of ones. That does not depend on
who came first. One pass over the list is **O(n) time**, and one number is O(1) space.

## The example in code

```python example
def odd_one_out(nums: list[int]) -> int:
    """The number that comes once, when all the others come twice."""
    result = 0
    for x in nums:
        result ^= x  # the second time takes the first one back
    return result


odd_one_out([6, 3, 6, 5, 3])  # 5
```

## Use it when

- Everything comes **twice** but for one, and you may use only O(1) space.
- Two lists should be the same, and one item is missing or too many.
- You must add without `+`, or ask in which bits two numbers differ.

> **More detail.**
>
> When a number comes three times, XOR does not cancel it. Counting in a [hash
> map](wiki:counting-and-grouping) always works, with O(n) space.

## Template

`missing` makes its own pairs: the numbers against the places 0 to n. `add` does what you do on
paper: `^` adds each column, and the carries go one place further on.

```python
def missing(nums: list[int]) -> int:
    """The number from 0 to n that is not among these n."""
    result = len(nums)
    for i, x in enumerate(nums):
        result ^= i ^ x  # every number that is there meets its index
    return result


def add(a: int, b: int) -> int:
    """a + b as 32-bit numbers, without a plus."""
    mask = 0xFFFFFFFF
    while b & mask:
        a, b = a ^ b, (a & b) << 1  # the sum without carries, and the carries
    return to_signed(a & mask)


def to_signed(x: int) -> int:
    """32 bits as a number that may be negative: the first bit is its sign."""
    return ~(x ^ 0xFFFFFFFF) if x >> 31 else x
```

> **More detail.**
>
> In `add`, `^` forgets the carries. A carry comes from a column where both have a 1, which is
> `a & b`, and belongs one place further on. Repeat until no carry is left.
>
> `add` takes at most 32 rounds, as each one moves the carries at least one place on.

## Common mistakes

![The numbers 3, 0 and 1 paired with the places, without n and with it](visuals/bits-start-at-n.json)

- Using it when the others come three times. An odd number of copies leaves one behind.
- Leaving out the mask in `add`. With a negative number the carries go on for ever in Python.
- Returning the 32 bits as they are. Then `-1` comes out as 4294967295.

> **More detail.**
>
> `missing` starts at n because the places only go up to n - 1. So `n` itself has to be put in by
> hand.
