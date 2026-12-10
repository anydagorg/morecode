`nums1` and `nums2` are each sorted in non-decreasing order. Return the median of all their values
taken together: the middle value when the total count is odd, or the mean of the two middle values
when it is even.

Aim for a running time of O(log(m + n)). Answers within `0.00001` of the right one are accepted.

## Examples

**Example 1**

```
Input: nums1 = [2, 5], nums2 = [3]
Output: 3.0
```

Merged, the values are `[2, 3, 5]`.

**Example 2**

```
Input: nums1 = [1, 4], nums2 = [6, 8]
Output: 5.0
```

The two middle values are 4 and 6.

**Example 3**

```
Input: nums1 = [], nums2 = [7]
Output: 7.0
```

## Constraints

- `0 <= len(nums1), len(nums2) <= 1000`
- `1 <= len(nums1) + len(nums2) <= 2000`
- `-10^6 <= nums1[i], nums2[i] <= 10^6`
