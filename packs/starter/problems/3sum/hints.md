## Hint 1

Trying every triple takes O(n³). Aim for O(n²).

## Hint 2

Sort the list. If you fix one value `a`, what must the other two add up to?

## Hint 3

For each index `i`, run two pointers on the part to its right, looking for a pair that sums to `-nums[i]`. Move the left pointer up when the sum is too small, the right one down when it is too big.

## Hint 4

To avoid repeated triples, skip a first value equal to the previous one, and after recording a match, move the left pointer past equal values.
