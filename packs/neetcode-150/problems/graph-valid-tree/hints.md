## Hint 1

A tree needs two things: it is connected, and it has no cycle. How many edges does a tree with `n`
nodes have?

## Hint 2

It always has `n - 1`. With any other number the answer is `False`, and with exactly that number you
only need to check one of the two properties.

## Hint 3

Either search from node 0 and see whether all nodes are reached, or add the edges to a union-find
and watch for one whose ends are already in the same group.
