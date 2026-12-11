## Linear scan

Look at each element in turn and return the first index holding `target`. It is correct, but makes
no use of the order.

- Time: O(n)
- Space: O(1)

## Recursive binary search

Compare `target` with the middle of the current range, then repeat on the one half that can still
contain it. An empty range means the value is absent.

```python
class Solution:
    def search(self, nums: list[int], target: int) -> int:
        def find(low: int, high: int) -> int:
            if low > high:
                return -1
            mid = (low + high) // 2
            if nums[mid] == target:
                return mid
            if nums[mid] < target:
                return find(mid + 1, high)
            return find(low, mid - 1)

        return find(0, len(nums) - 1)
```

- Time: O(log n)
- Space: O(log n) for the call stack

## Iterative binary search

The same halving with two indices and a loop. Both `low` and `high` stay inside the range, so the
loop runs while `low <= high`, and each step moves past `mid`.

```python
class Solution:
    def search(self, nums: list[int], target: int) -> int:
        low, high = 0, len(nums) - 1
        while low <= high:
            mid = (low + high) // 2
            if nums[mid] < target:
                low = mid + 1
            elif nums[mid] > target:
                high = mid - 1
            else:
                return mid
        return -1
```

- Time: O(log n)
- Space: O(1)

The standard library does the halving too: `bisect.bisect_left(nums, target)` gives the first
index whose value is not below `target`, which you then check.
