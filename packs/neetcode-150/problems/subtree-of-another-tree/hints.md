## Hint 1

You already know how to test whether two trees are identical. Which nodes of `root` could be the
top of a copy?

## Hint 2

Trying every node of `root` costs O(m·n) for trees of `m` and `n` nodes. That passes, but the same
parts of the tree are compared again and again.

## Hint 3

To do better, turn each subtree into something comparable at once: write both trees out with a
marker for every missing child and search one text in the other, or give equal subtrees the same
number.
