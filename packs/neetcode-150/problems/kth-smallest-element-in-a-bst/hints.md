## Hint 1

Collecting all the values and sorting them works. What does the search tree already tell you about
their order?

## Hint 2

An in-order traversal (left subtree, node, right subtree) visits the values from smallest to
largest.

## Hint 3

Count the nodes as you visit them and stop at the `k`th. With your own stack, you can return from
the middle of the traversal at once.
