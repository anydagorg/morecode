## Hint 1

Checking every pair works, but takes O(n²) time. What would you need to know, at each number, to
find its partner at once?

## Hint 2

For each value `x`, the partner is `target - x`. Keep a dictionary from each value seen so far to
its index.
