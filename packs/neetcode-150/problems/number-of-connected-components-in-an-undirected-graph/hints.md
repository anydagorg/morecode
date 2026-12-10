## Hint 1

Starting from any node, you can reach its whole component and nothing else. How often would you
have to start before every node has been seen?

## Hint 2

Run a depth-first or breadth-first search from each node that is still unvisited, and count the
searches.

## Hint 3

Another way: begin with `n` separate groups and add the edges one at a time with a union-find. Each
edge that joins two different groups lowers the count by one.
