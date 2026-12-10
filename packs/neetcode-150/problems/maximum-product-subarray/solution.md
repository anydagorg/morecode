## Brute force

Start a run at every position and extend it one element at a time, keeping the product.

```python
class Solution:
    def maxProduct(self, nums: list[int]) -> int:
        best = nums[0]
        for i in range(len(nums)):
            product = 1
            for j in range(i, len(nums)):
                product *= nums[j]
                best = max(best, product)
        return best
```

- Time: O(n²)
- Space: O(1)

## Prefix and suffix products

In a stretch without zeros, if the count of negatives is even the whole stretch is best. If it is
odd, the best run drops everything up to the first negative or from the last one on. So the answer
is always a prefix or a suffix of a stretch: scan from both ends, restarting after each zero.

```python
class Solution:
    def maxProduct(self, nums: list[int]) -> int:
        best = nums[0]
        for values in (nums, nums[::-1]):
            product = 1
            for x in values:
                product *= x
                best = max(best, product)
                if product == 0:
                    product = 1
        return best
```

- Time: O(n)
- Space: O(n) for the reversed copy

## Largest and smallest so far

Keep the largest and the smallest product of a run ending at the current element. A negative value
swaps their roles, which taking the maximum and minimum of all three candidates handles by itself.

```python
class Solution:
    def maxProduct(self, nums: list[int]) -> int:
        best = nums[0]
        high = low = 1
        for x in nums:
            a, b = high * x, low * x
            high = max(x, a, b)
            low = min(x, a, b)
            best = max(best, high)
        return best
```

- Time: O(n)
- Space: O(1)
