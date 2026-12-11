## Hint 1

This is a shortest path with a limit on the number of edges, so plain Dijkstra, which keeps one
best cost per city, can throw away a trip you need.

## Hint 2

Bellman-Ford builds shortest paths one edge per round. Which round corresponds to `k` stops?

## Hint 3

Run `k + 1` rounds. In each, extend only the fares from the previous round, writing into a copy, so
one round never adds two flights.
