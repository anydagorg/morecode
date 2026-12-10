## Hint 1

Multiplying everything else again for each position is O(n²). Which work is repeated from one
position to the next?

## Hint 2

The values other than `nums[i]` are those to its left and those to its right. What would you
need to know about each side?

## Hint 3

Record the product of everything before each position in one pass from the left, and the product
of everything after it in one pass from the right. `answer[i]` is the two multiplied.

## Hint 4

For O(1) extra space, write the left products straight into `answer`, then multiply in the right
products while keeping only a running total.
