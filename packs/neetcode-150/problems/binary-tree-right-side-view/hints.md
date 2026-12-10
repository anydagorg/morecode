## Hint 1

Following only right children is not enough. What if the right side runs out while the left side
goes deeper?

## Hint 2

Exactly one node per depth is visible: the last one on that level when read from left to right.

## Hint 3

Walk the tree level by level (breadth-first search) and keep the last value of each level.
