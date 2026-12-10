## Hint 1

From a step you can move one or two. Recursing on both is O(2ⁿ) because the same steps are counted again and again.

## Hint 2

Remember each answer once: this is dynamic programming. The last move into step `i` came from `i - 1` or `i - 2`.

## Hint 3

So `ways(i) = ways(i - 1) + ways(i - 2)`, and only the last two values are ever needed.
