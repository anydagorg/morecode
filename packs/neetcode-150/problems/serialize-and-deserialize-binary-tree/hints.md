## Hint 1

A list of the values alone does not give the shape back. What has to be written where a node has no
child?

## Hint 2

Walk the tree in a fixed order, and write a marker such as `N` for every missing child, with a
separator between entries so that `-1` and `12` stay whole.

## Hint 3

Rebuild in the same order. In preorder: read the next entry; a marker means no node, otherwise make
the node, then build its left subtree and then its right one from what follows.
