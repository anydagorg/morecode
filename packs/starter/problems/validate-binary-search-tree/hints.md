## Hint 1

Checking, for each node, every value in both subtrees is O(n²). Comparing a node only with its children is not enough: a deeper node can still break the rule.

## Hint 2

Pass down the range of values a node is allowed to have.

## Hint 3

The root may be anything. Going left lowers the upper bound to the parent's value; going right raises the lower bound.
