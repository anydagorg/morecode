## Hint 1

Clearing rows and columns as soon as you meet a 0 creates new zeros that you cannot tell from the
original ones. First find out what has to be cleared, then clear it.

## Hint 2

One flag per row and one per column is enough to remember that, using O(m + n) memory.

## Hint 3

For constant memory, store those flags in the first row and first column of the matrix itself.

## Hint 4

Before writing any flag, note in two variables whether the first row and the first column held a 0.
Clear them last.
