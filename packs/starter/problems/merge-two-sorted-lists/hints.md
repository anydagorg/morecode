## Hint 1

Copying all values to a list, sorting and rebuilding works but wastes the order you already have. Aim for O(n + m) time and O(1) extra space.

## Hint 2

Start from a dummy node so the head needs no special case. Repeatedly attach the smaller of the two current nodes and advance that list.

## Hint 3

When one list runs out, attach the whole rest of the other: it is already sorted.
