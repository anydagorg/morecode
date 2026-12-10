## Hint 1

Start by counting how often each value occurs. How do you then pick the `k` largest counts?

## Hint 2

Sorting the values by their count takes O(n log n). A count is never larger than `len(nums)`:
can you use that instead of sorting?

## Hint 3

Make one bucket per possible count and put each value in the bucket of its count. Read the buckets
from the highest count down until you have `k` values.
