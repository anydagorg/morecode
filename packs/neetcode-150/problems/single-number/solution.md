## Brute force

For each value, count how many times it occurs in the list and return the first one that occurs
once.

- Time: O(n²)
- Space: O(1)

## Hash set

Add a value the first time it is met and remove it the second time. Only the single one is left.

```python
class Solution:
    def singleNumber(self, nums: list[int]) -> int:
        seen: set[int] = set()
        for x in nums:
            seen ^= {x}
        return seen.pop()
```

- Time: O(n)
- Space: O(n)

## XOR

`x ^ x` is `0` and `x ^ 0` is `x`, and XOR gives the same result in any order. XOR-ing every value
therefore cancels each pair and leaves the single one. Python's integers keep this true for
negative values too.

```python
class Solution:
    def singleNumber(self, nums: list[int]) -> int:
        result = 0
        for x in nums:
            result ^= x
        return result
```

- Time: O(n)
- Space: O(1)
