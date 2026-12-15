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

A computer keeps a whole number as a row of ones and zeros. Each place is worth twice the one after
it: 1, 2, 4, 8 and so on. Some operations work on all the places at once, each by itself.

![12 and 10 joined with and, or and exclusive or](visuals/and-or-xor.json)

## What does your problem ask?

- To find the one without a partner, or to add without `+`: [XOR](wiki:xor)
- To count, read, set or turn around single bits: [Shifts and masks](wiki:shifts-and-masks)

Turning the **digits** of a number around is not about bits: see [Digits and
powers](wiki:digits-and-powers).

## The moves to know

| Expression | Gives |
|---|---|
| `x ^ x`, `x ^ 0` | `0`, `x` |
| `x & 1` | the lowest bit: 1 for an odd number |
| `x >> i & 1` | bit `i` |
| `x \| 1 << i` | `x` with bit `i` set |
| `x & (x - 1)` | `x` without its lowest 1 |
| `x & -x` | only the lowest 1 |

With the two numbers of the drawing:

```python example
a, b = 0b1100, 0b1010  # 12 and 10

a & b  # 8
a | b  # 14
a ^ b  # 6
a >> 2 & 1  # 1: bit 2 of 12, worth 4
a & (a - 1)  # 8: without its lowest 1
```

## In Python

A whole number has no fixed width here. A negative one acts as if it had ones without end in front:

- `x >> 1` of a negative number never gets to 0. It stops at `-1`, so `while x` runs for ever.
- `x & 0xFFFFFFFF` keeps the last 32 bits, as other languages do. The result is never negative.

`+` and `-` bind tighter than the shifts, and the shifts tighter than `&`, `^` and `|`. So
`1 << n - 1` is `1 << (n - 1)`, and `x >> i & 1` needs no brackets.

## Cost

**O(1) time** for each operation on numbers of 32 or 64 bits, and O(1) space. A set of up to
about 20 items fits well in one number, with one bit for each: `1 << 20` is about a million sets.

## Common mistakes

- `^` is not "to the power of". That is `**`.
- `&` in place of `and`. `2 & 1` is 0, though both numbers count as true.
- Moving code over from another language. `x & 1 == 0` asks whether `x` is even here. In C and Java
  it needs brackets.
