## Hint 1

Adding up every subarray works, but there are O(n²) of them. Can one pass over the list be enough?

## Hint 2

Think about the best sum of a run that ends exactly at the current element. How does it follow from
the best run ending at the element before?

## Hint 3

Either extend the previous run or start a new one at the current element, whichever sum is larger.
Keep the largest value seen along the way (Kadane's algorithm).
