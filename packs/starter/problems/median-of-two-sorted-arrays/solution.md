## Merge and read the middle

Merge (or concatenate and sort) the two lists and take the middle value or values.

- Time: O(m + n) when merging
- Space: O(m + n)

## Binary search for the partition

Make `a` the shorter list. Choose `i`, the last index of `a` on the left side; then `b` must give the
other `half - i - 2` as its last left index, so the left side holds `half` values. The split is
correct when `a_left <= b_right` and `b_left <= a_right`. If `a_left` is too big, move `i` down,
otherwise up.

```python
class Solution:
    def findMedianSortedArrays(self, nums1: list[int], nums2: list[int]) -> float:
        a, b = sorted((nums1, nums2), key=len)
        total = len(a) + len(b)
        half = total // 2
        low, high = 0, len(a) - 1
        while True:
            i = (low + high) // 2
            j = half - i - 2
            a_left = a[i] if i >= 0 else float("-inf")
            a_right = a[i + 1] if i + 1 < len(a) else float("inf")
            b_left = b[j] if j >= 0 else float("-inf")
            b_right = b[j + 1] if j + 1 < len(b) else float("inf")
            if a_left <= b_right and b_left <= a_right:
                if total % 2:
                    return float(min(a_right, b_right))
                return (max(a_left, b_left) + min(a_right, b_right)) / 2
            if a_left > b_right:
                high = i - 1
            else:
                low = i + 1
```

- Time: O(log(min(m, n)))
- Space: O(1)
