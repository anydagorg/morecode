## Hint 1

At speed `k`, how many hours does one pile of `x` bananas take? And what is a speed that is surely
fast enough?

## Hint 2

A pile takes `ceil(x / k)` hours, and since `h` is at least the number of piles, `max(piles)`
always works. Trying every speed from 1 upwards is too slow when piles are huge.

## Hint 3

If a speed is fast enough, every higher speed is too. That monotonic yes/no answer lets you binary
search between `1` and `max(piles)`.
