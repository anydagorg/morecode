## Hint 1

Every path has one highest node, where it comes up on one side and goes down on the other. How long
can the longest path with a given highest node be?

## Hint 2

It is the height of the left subtree plus the height of the right subtree. Computing those heights
again for each node costs O(n²).

## Hint 3

Write one depth-first search that returns the height of a subtree, and while it has both children's
heights in hand, update the best diameter seen.
