## Hint 1

Checking every pair works but takes O(n²). Aim for O(n) time and O(n) space.

## Hint 2

You want `nums[i] + nums[j] == target` with `i != j`. Rearrange it: once `i` is fixed, which value must `nums[j]` be?

## Hint 3

Walk the list once. For each value `x`, ask whether `target - x` has been seen; keep a dictionary from each seen value to its index.
