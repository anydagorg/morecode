## Hint 1

A tree plus one link has exactly one loop. Add the links one at a time, in order: what is special
about the moment the loop appears?

## Hint 2

The link that closes the loop joins two nodes that were already connected, and it is the loop's
latest link in the list.

## Hint 3

Use a union-find structure to track which nodes are connected. The first link whose two ends already
share a root is the answer.
