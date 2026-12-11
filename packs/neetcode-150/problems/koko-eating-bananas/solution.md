## Brute force

Try the speeds `1, 2, 3, …` and return the first whose total hours, the sum of `ceil(pile / k)`,
is at most `h`. With piles up to 10^9 this is far too slow.

- Time: O(n * m), where m is the largest pile
- Space: O(1)

## Binary search on the speed

Going faster never needs more hours, so the speeds split into a run that is too slow followed by a
run that is fast enough. Binary search for the border between them. The range starts as `1` to
`max(piles)`: the upper end always works, because every pile then takes one hour and
`h >= len(piles)`.

`(pile + speed - 1) // speed` rounds up using integers only.

```python
class Solution:
    def minEatingSpeed(self, piles: list[int], h: int) -> int:
        low, high = 1, max(piles)
        while low < high:
            speed = (low + high) // 2
            if sum((pile + speed - 1) // speed for pile in piles) <= h:
                high = speed
            else:
                low = speed + 1
        return low
```

- Time: O(n log m)
- Space: O(1)
