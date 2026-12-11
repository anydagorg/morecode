## Hint 1

The depth of a tree is defined by the depths of its two subtrees. What is it for an empty tree?

## Hint 2

Depth-first search: the depth at a node is `1 + max(left_depth, right_depth)`.

## Hint 3

A very uneven tree makes the recursion as deep as the number of nodes. A queue or an explicit stack avoids that.
