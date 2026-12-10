## Hint 1

Think about one position at a time: what decides how much water stands above bar `i`?

## Hint 2

It is the tallest bar to its left and the tallest to its right: the water is `min(left_max, right_max) - height[i]`.

## Hint 3

Finding both maxima afresh for every position is O(n²). You could precompute them in two arrays, one built left to right and one right to left.

## Hint 4

You can drop the arrays: move two pointers inward, always from the side whose maximum is smaller. That side's maximum alone decides its water.
