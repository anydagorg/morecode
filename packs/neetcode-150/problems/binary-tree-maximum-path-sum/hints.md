## Hint 1

Every path has one highest node, where it may come up from one side and go down the other. What is
the best path with a given node on top?

## Hint 2

It is the node's value, plus the best downward path in the left subtree, plus the best one in the
right subtree, leaving out a side whose sum is negative.

## Hint 3

A parent can only extend a path that goes down one side. So compute the best total at each node,
but return to the parent the node's value plus the larger side only.
