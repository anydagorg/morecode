## Hint 1

Think of the grid as a graph: each land square is linked to the land squares beside it. An island
is one connected group.

## Hint 2

Starting from any square of an island, a depth-first or breadth-first search reaches all of it.
Count the squares as you visit them.

## Hint 3

Scan the whole grid and start a search from every land square not yet visited. Marking squares as
visited means each one is counted once; keep the largest count.
