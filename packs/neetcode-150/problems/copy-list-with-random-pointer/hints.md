## Hint 1

Copying along `next` is easy. The trouble is `random`: it may point to a node whose copy does not
exist yet.

## Hint 2

Do it in two passes. First make a copy of every node; then, with all of them in existence, set the
pointers.

## Hint 3

To set the pointers you must get from an original node to its copy. A dictionary from one to the
other does that.

## Hint 4

Without the dictionary: put each copy right after its original. Then the copy of `node.random` is
`node.random.next`.
