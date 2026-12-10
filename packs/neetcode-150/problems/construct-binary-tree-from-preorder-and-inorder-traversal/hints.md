## Hint 1

Which node of the tree can you name immediately from `preorder`?

## Hint 2

Find that root in `inorder`: everything before it belongs to the left subtree, everything after it
to the right one. The same construction applies to each side.

## Hint 3

Searching `inorder` each time and slicing the lists costs O(n²). Store each value's position in a
dictionary, and pass index ranges instead of copies.

## Hint 4

If you build the left subtree before the right, the roots come out of `preorder` in order, so you
can simply take the next value each time.
