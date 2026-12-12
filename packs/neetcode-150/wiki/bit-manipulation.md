+++
title = "Bit manipulation"
topics = ["Bit Manipulation"]
overview = "Work on ones and zeros"
problems = [
  "single-number",
  "number-of-1-bits",
  "counting-bits",
  "reverse-bits",
  "missing-number",
  "sum-of-two-integers",
  "reverse-integer",
]
+++

Treat an integer as a row of bits. `&`, `|`, `^`, `~`, `<<` and `>>` work on all of them at once.

## Signals

- "Without using `+`", or "using O(1) extra space" over numbers that pair up.
- Counting, reversing or testing bits.
- A set of at most about 20 items, stored as one number (a bitmask).

## The facts to know

| Expression | Gives |
|---|---|
| `x ^ x`, `x ^ 0` | `0`, `x` |
| `x & 1` | the lowest bit |
| `x >> i & 1` | bit `i` |
| `x \| 1 << i` | `x` with bit `i` set |
| `x & (x - 1)` | `x` without its lowest set bit |
| `x & -x` | only the lowest set bit |

## Template

```python
def odd_one_out(nums: list[int]) -> int:
    result = 0
    for x in nums:
        result ^= x  # pairs cancel
    return result


def set_bits(x: int) -> int:  # x >= 0
    count = 0
    while x:
        x &= x - 1
        count += 1
    return count


def to_signed_32(x: int) -> int:
    x &= 0xFFFFFFFF
    return x - (1 << 32) if x >> 31 else x
```

## Cost

**O(1) per operation** on machine-sized numbers, so O(number of bits) per value and O(1) space.

## Common mistakes

- Python integers have no fixed width: a negative number has endless leading ones. Mask with
  `0xFFFFFFFF` to act like 32 bits, then convert back.
- `+` and `-` bind tighter than shifts and `&`: `1 << n - 1` is `1 << (n - 1)`.
- `>>` keeps the sign: `-1 >> 1` is still `-1`.
- Looping `while x` on a negative number, which never ends.
