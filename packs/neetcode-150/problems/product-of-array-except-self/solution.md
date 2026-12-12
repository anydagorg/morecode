## Brute force

For each position, multiply all the other values.

```python
class Solution:
    def productExceptSelf(self, nums: list[int]) -> list[int]:
        answer: list[int] = []
        for i in range(len(nums)):
            product = 1
            for j, x in enumerate(nums):
                if i != j:
                    product *= x
            answer.append(product)
        return answer
```

- Time: O(n²)
- Space: O(1) besides the returned list

## Prefix and suffix lists

`before[i]` is the product of the values left of `i`, and `after[i]` of those right of it. Each is
built in one pass, and `answer[i]` is `before[i] * after[i]`.

```python
class Solution:
    def productExceptSelf(self, nums: list[int]) -> list[int]:
        n = len(nums)
        before = [1] * n
        after = [1] * n
        for i in range(1, n):
            before[i] = before[i - 1] * nums[i - 1]
        for i in range(n - 2, -1, -1):
            after[i] = after[i + 1] * nums[i + 1]
        return [a * b for a, b in zip(before, after)]
```

- Time: O(n)
- Space: O(n)

## Two passes, constant extra space

Write the left products directly into `answer`. A second pass from the right multiplies each entry
by a running product of the values after it, so no second list is needed.

```python
class Solution:
    def productExceptSelf(self, nums: list[int]) -> list[int]:
        answer = [1] * len(nums)
        prefix = 1
        for i, x in enumerate(nums):
            answer[i] = prefix
            prefix *= x
        suffix = 1
        for i in range(len(nums) - 1, -1, -1):
            answer[i] *= suffix
            suffix *= nums[i]
        return answer
```

- Time: O(n)
- Space: O(1) besides the returned list
