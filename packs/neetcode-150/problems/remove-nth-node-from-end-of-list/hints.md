## Hint 1

Counting the nodes first tells you which position from the front to remove. To remove a node you
change the `next` of the one before it.

## Hint 2

Can you do it in one pass? Use two pointers that stay a fixed distance apart.

## Hint 3

Send one pointer `n` nodes ahead, then move it together with a second one that starts at a dummy
node before the head. When the first runs off the end, the second is just before the node to
remove.
