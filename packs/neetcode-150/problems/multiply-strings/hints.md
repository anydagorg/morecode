## Hint 1

Think of long multiplication on paper: every digit of one number is multiplied by every digit of
the other.

## Hint 2

The product of an `m`-digit and an `n`-digit number has at most `m + n` digits, so you can prepare
a list of that size and add into it directly.

## Hint 3

The product of `num1[i]` and `num2[j]` belongs at index `i + j + 1`, with its carry going to
`i + j`. Strip leading zeros at the end, but keep `"0"` for a zero result.
