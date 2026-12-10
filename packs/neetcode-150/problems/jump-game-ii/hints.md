## Hint 1

Trying every possible sequence of jumps takes exponential time. The fewest jumps from an index
depends only on the fewest jumps from the indices it can reach.

## Hint 2

Think in layers: which indices can be reached with 0 jumps, with 1, with 2? Each layer is one
unbroken range of indices.

## Hint 3

Scan the current range and note the farthest index any of its positions reaches. The next range
ends there, and moving to it costs one jump.
