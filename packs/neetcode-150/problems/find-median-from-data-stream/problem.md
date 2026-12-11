Numbers arrive one at a time, and at any moment you may be asked for the *median* of all those seen
so far: the middle one in sorted order, or the mean of the two middle ones when there is an even
number of them.

Write the class `MedianFinder`:

- `MedianFinder()` starts with no numbers.
- `addNum(num)` takes in one more number.
- `findMedian()` returns the median of the numbers taken in. Answers within `10^-5` of the right one
  are accepted.

## Examples

**Example 1**

```
Input: calls = [["addNum", 5], ["addNum", 2], ["findMedian"], ["addNum", 9], ["findMedian"]]
Output: [null, null, 3.5, null, 5.0]
```

Each call's result, in order; `null` for the calls that return nothing. First the numbers are
`2, 5`, then `2, 5, 9`.

**Example 2**

```
Input: calls = [["addNum", -4], ["findMedian"], ["addNum", -4], ["findMedian"], ["addNum", 7], ["findMedian"]]
Output: [null, -4.0, null, -4.0, null, -4.0]
```

**Example 3**

```
Input: calls = [["addNum", 1], ["addNum", 2], ["addNum", 3], ["addNum", 4], ["findMedian"]]
Output: [null, null, null, null, 2.5]
```

## Constraints

- `-10^5 <= num <= 10^5`
- `findMedian` is only called after at least one `addNum`.
- At most `5 * 10^4` calls in total.
