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

A computer keeps a whole number as a row of ones and zeros, its **bits**. From the right they are
worth 1, 2, 4, 8 and so on, each twice the one before.

## What does your problem ask?

![A number without a partner, beside the ones among the bits of a number](visuals/bits-which-tool.json)

- The one without a partner, or adding without `+`: [XOR](wiki:xor)
- Counting, reading, setting or turning around single bits: [Shifts and masks](wiki:shifts-and-masks)

> **More detail.**
>
> Turning the **digits** of a number around is not about bits: see [Digits and
> powers](wiki:digits-and-powers).

## The moves to know

![12 and 10 joined with and, or and exclusive or](visuals/and-or-xor.json)

All the places are worked out at once. So each operation takes **O(1) time** and O(1) space.

| Move | Gives |
|---|---|
| `x ^ x`, `x ^ 0` | `0`, `x` |
| `x & 1` | the lowest bit: 1 for an odd number |
| `x >> i & 1` | bit `i` |
| `x \| 1 << i` | `x` with bit `i` set |
| `x & (x - 1)` | `x` without its lowest 1 |
| `x & -x` | only the lowest 1 |

```python example
a, b = 0b1100, 0b1010  # 12 and 10

a & b  # 8
a | b  # 14
a ^ b  # 6
a >> 2 & 1  # 1: bit 2 of 12, worth 4
a & (a - 1)  # 8: without its lowest 1
```

> **More detail.**
>
> O(1) holds for numbers of 32 or 64 bits.
>
> A set of up to about 20 items fits well in one number, with one bit for each: `1 << 20` is about a
> million sets.
>
> `+` and `-` bind tighter than the shifts, and the shifts tighter than `&`, `^` and `|`. So
> `1 << n - 1` is `1 << (n - 1)`, and `x >> i & 1` needs no brackets.

## Common mistakes

- `^` is not "to the power of". That is `**`.
- `&` in place of `and`. `2 & 1` is 0, though both numbers count as true.
- `while x` with `x >>= 1` runs for ever on a negative number: it stops at `-1`, never at 0.

> **More detail.**
>
> A whole number has no fixed width in Python. A negative one acts as if it had ones without end in
> front.
>
> `x & 0xFFFFFFFF` keeps the last 32 bits, as other languages do. The result is never negative.
>
> Take care with code from another language. `x & 1 == 0` asks whether `x` is even here. In C and
> Java it needs brackets.
