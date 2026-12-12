## Hint 1

Simulating the game is enough. The question is how to get the two heaviest stones quickly, again
and again.

## Hint 2

Sorting before every turn works but repeats work. Which structure hands you the largest item and
accepts new ones cheaply?

## Hint 3

Use a max-heap. Python's `heapq` is a min-heap, so store the weights negated.
