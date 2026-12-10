## Brute force

From every value, keep counting upwards while the next number is in the list.

```python
class Solution:
    def longestConsecutive(self, nums: list[int]) -> int:
        longest = 0
        for x in nums:
            end = x
            while end in nums:
                end += 1
            longest = max(longest, end - x)
        return longest
```

- Time: O(n³) with list lookups, or O(n²) with a set
- Space: O(1)

## Sorting

After sorting the distinct values, a run is a stretch where each value is one more than the one
before it.

```python
class Solution:
    def longestConsecutive(self, nums: list[int]) -> int:
        longest = length = 0
        previous = None
        for x in sorted(set(nums)):
            length = length + 1 if previous is not None and x == previous + 1 else 1
            longest = max(longest, length)
            previous = x
        return longest
```

- Time: O(n log n)
- Space: O(n)

## Hash set

Keep the values in a set and count only from the start of a run, a value `x` whose `x - 1` is
absent. Each run is then walked once, so the whole thing is linear.

```python
class Solution:
    def longestConsecutive(self, nums: list[int]) -> int:
        values = set(nums)
        longest = 0
        for x in values:
            if x - 1 not in values:
                end = x + 1
                while end in values:
                    end += 1
                longest = max(longest, end - x)
        return longest
```

Loop over the set rather than over `nums`: otherwise a run's start that is repeated many times is
walked again for each copy.

- Time: O(n)
- Space: O(n)
