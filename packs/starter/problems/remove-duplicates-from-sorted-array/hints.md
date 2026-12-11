## Hint 1

Because the list is sorted, equal values sit next to each other. Aim for O(n) time and O(1) extra space.

## Hint 2

Use one position to read every item and another to write the next new value.

## Hint 3

The first item is always kept. A later item is new exactly when it differs from the item before it; copy it to the write position and move that position on.
