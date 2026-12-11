## Hint 1

Each machine first hears the message along its shortest path from `k`. What does the answer look
like once you know all those shortest distances?

## Hint 2

The weights are never negative, so Dijkstra's algorithm applies. Run it until the heap is empty,
not just until one target is reached.

## Hint 3

The answer is the largest shortest distance, or `-1` if fewer than `n` machines were reached.
