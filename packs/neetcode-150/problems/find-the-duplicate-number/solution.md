## Hash set

Remember the values seen and return the first that comes round again. Simple and fast, but it needs
extra memory.

```python
class Solution:
    def findDuplicate(self, nums: list[int]) -> int:
        seen: set[int] = set()
        for x in nums:
            if x in seen:
                return x
            seen.add(x)
        return -1
```

- Time: O(n)
- Space: O(n)

## Binary search on the value

Count how many entries are at most `mid`. Without a repeat at or below `mid` that count cannot
exceed `mid`; if it does, the answer is `mid` or lower. This keeps `nums` untouched and uses no
extra memory, at the cost of a log factor.

```python
class Solution:
    def findDuplicate(self, nums: list[int]) -> int:
        low, high = 1, len(nums) - 1
        while low < high:
            mid = (low + high) // 2
            if sum(x <= mid for x in nums) > mid:
                high = mid
            else:
                low = mid + 1
        return low
```

- Time: O(n log n)
- Space: O(1)

## Fast and slow pointers

Treat each entry as a link: from position `i` go to position `nums[i]`. No value is `0`, so
position `0` is never revisited and the walk from it leads into a cycle. The cycle's entrance has
two incoming links, which means its index is the value that appears twice or more.

First move one pointer one step and another two steps until they meet. Then start a third pointer
at `0` and advance it together with the slow one; they meet at the entrance.

```python
class Solution:
    def findDuplicate(self, nums: list[int]) -> int:
        slow = fast = 0
        while True:
            slow = nums[slow]
            fast = nums[nums[fast]]
            if slow == fast:
                break
        start = 0
        while start != slow:
            start = nums[start]
            slow = nums[slow]
        return start
```

- Time: O(n)
- Space: O(1)
