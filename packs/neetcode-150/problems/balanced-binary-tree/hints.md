## Hint 1

Checking only the root is not enough: the condition must hold at every node.

## Hint 2

Asking for both subtree heights at each node, computed from scratch, takes O(n²) in the worst case.
Can one traversal give you the height and the verdict together?

## Hint 3

Have a depth-first search return each subtree's height, or a marker such as `-1` once something
below is unbalanced, and pass that marker straight up.
