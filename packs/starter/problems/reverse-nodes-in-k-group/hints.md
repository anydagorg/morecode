## Hint 1

Copying values into an array and reversing slices of it is easy but uses O(n) space. Aim for O(1) extra space by re-linking nodes.

## Hint 2

You already know how to reverse a linked list. Here you reverse one segment at a time and stitch it back between the part before and the part after.

## Hint 3

Use a dummy node. For each group, first walk `k` nodes ahead: if you run out, stop. Remember the node after the group, reverse the group, then connect the previous tail to its new head.
