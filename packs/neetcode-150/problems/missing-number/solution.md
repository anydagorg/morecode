## Sorting

After sorting, the first index that does not hold its own number is the missing one. If every index
matches, `n` is missing.

```python
class Solution:
    def missingNumber(self, nums: list[int]) -> int:
        for i, x in enumerate(sorted(nums)):
            if i != x:
                return i
        return len(nums)
```

- Time: O(n log n)
- Space: O(n) for the sorted copy

## Hash set

Put the values in a set and return the first number of the range that is not in it.

```python
class Solution:
    def missingNumber(self, nums: list[int]) -> int:
        present = set(nums)
        for i in range(len(nums) + 1):
            if i not in present:
                return i
        return len(nums)
```

- Time: O(n)
- Space: O(n)

## Sum of the range

The numbers 0 to `n` add up to `n(n + 1) / 2`. What `nums` falls short of that is the missing
number.

```python
class Solution:
    def missingNumber(self, nums: list[int]) -> int:
        n = len(nums)
        return n * (n + 1) // 2 - sum(nums)
```

- Time: O(n)
- Space: O(1)

## XOR

`x ^ x` is 0, and XOR does not care about order. XOR together every index, `n` and every value: each
number in the list appears twice and cancels, leaving the missing one. Unlike a sum, this cannot
overflow in languages with fixed-size integers.

```python
class Solution:
    def missingNumber(self, nums: list[int]) -> int:
        missing = len(nums)
        for i, x in enumerate(nums):
            missing ^= i ^ x
        return missing
```

- Time: O(n)
- Space: O(1)
