## Hint 1

Merging the two lists and reading the middle is O(m + n). The sortedness allows something logarithmic: O(log(min(m, n))).

## Hint 2

If the lists were merged, half of the values would lie left of the median. Can you find which of them come from `nums1` without merging?

## Hint 3

Binary search how many items the shorter list contributes to the left half; the other list contributes the rest.

## Hint 4

A split is right when each left side's largest value is no bigger than the other right side's smallest. Use infinities for empty sides.

## Hint 5

Once the split is right, an odd total's median is the smaller of the two right minima; an even one averages the larger left maximum and the smaller right minimum.
