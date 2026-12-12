## Hint 1

Collecting every value, sorting and building a new list works. How can you use the fact that each
list is already sorted?

## Hint 2

The next node of the answer is always the smallest of the current heads. Merging the lists one by
one into a growing result, or scanning all `k` heads each time, costs O(n·k).

## Hint 3

Either keep the heads in a min-heap, or merge the lists in pairs, round after round, until one is
left. Both take O(n log k) for `n` nodes.
