## Hint 1

The tree is ordered: comparing a node's value with `p`'s and `q`'s tells you on which side of the
node each of them is.

## Hint 2

If both are smaller than the current node, the answer is on the left. If both are larger, it is on
the right.

## Hint 3

The first node where neither of those holds is the answer: the two part ways there, or the node is
one of them.
