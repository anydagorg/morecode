## Hint 1

You can look at the bits one at a time: `n & 1` is the lowest bit, and `n >> 1` drops it.

## Hint 2

Can you skip the zeros altogether? Compare the binary forms of `n` and `n - 1`.

## Hint 3

`n & (n - 1)` is `n` with its lowest 1 turned into 0. Count how many times you can do that before
nothing is left.
