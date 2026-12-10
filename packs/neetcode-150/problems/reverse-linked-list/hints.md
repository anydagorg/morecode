## Hint 1

Copying the values into a list and building a new linked list works, but needs O(n) extra space.
The links of the existing nodes can be changed instead.

## Hint 2

Try a list of just two nodes, `[2, 3]`: which `next` has to point where afterwards?

## Hint 3

Walk the list while keeping the previous node. Save the current node's `next` before you overwrite
it, or you lose the rest of the list.
