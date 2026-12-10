## Hint 1

The bit at position `i`, counted from the right, has to end up at position `31 - i`.

## Hint 2

`(n >> i) & 1` reads one bit, and `<<` puts it where you want it.

## Hint 3

Or build the answer like a stack: shift it left by one, add the lowest bit of `n`, and shift `n`
right. Do this exactly 32 times, even after `n` has become 0.
