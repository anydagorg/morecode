+++
title = "Two pointers"
topics = ["Two Pointers"]
overview = "Both ends close in"
problems = [
  "valid-palindrome",
  "remove-duplicates-from-sorted-array",
  "two-sum-ii-input-array-is-sorted",
  "3sum",
  "container-with-most-water",
  "trapping-rain-water",
]
+++

Keep two indices in a list and move them by a rule that never has to go back. Each step rules out
every pair that used the position you leave.

## Signals

- The input is sorted, or sorting it loses nothing the answer needs.
- You want a pair or triple with a given sum, or the best pair of positions.
- You compare the two ends: palindromes, reversing, areas between two walls.
- You must rewrite a list in place with O(1) extra memory.

## Template

```python
def pair_with_sum(nums: list[int], target: int) -> tuple[int, int] | None:
    left, right = 0, len(nums) - 1  # nums is sorted
    while left < right:
        total = nums[left] + nums[right]
        if total == target:
            return left, right
        if total < target:
            left += 1
        else:
            right -= 1
    return None


def compact(nums: list[int], keep) -> int:
    write = 0
    for x in nums:  # the reader never falls behind the writer
        if keep(x):
            nums[write] = x
            write += 1
    return write  # nums[:write] is the result
```

For triples, fix the first value in a loop and run the pair search on the rest.

## Cost

The pointers move at most n steps in total: **O(n) time, O(1) space**. Sorting first makes it
O(n log n); triples are O(n²).

## Common mistakes

- `left <= right` where a pair needs two different positions.
- Moving a pointer without a reason that the skipped pairs cannot win. State that reason first.
- Forgetting to skip equal values after a match, which repeats answers.
- Sorting when the answer is the original indices.

When both pointers move forward and what lies between them matters, it is a
[sliding window](wiki:sliding-window). Two speeds on a chain belong to
[linked lists](wiki:linked-list).
