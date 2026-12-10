## Hint 1

Searching the list for each number from 0 to `n` takes O(n²). A set of the values brings that down
to O(n), at the price of O(n) memory.

## Hint 2

You know exactly which numbers should be there. Compare something about the full range with the
same thing about `nums`.

## Hint 3

The sum of the range minus the sum of the list is the answer. So is the XOR of all of both: every
number that appears twice cancels out.
