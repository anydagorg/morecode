## Merge the safe entries

Values never shrink, so an entry that exceeds `target` in any position can never take part. Every
other entry can be merged freely without overshooting, so merge them all and compare.

```python
class Solution:
    def mergeTriplets(self, triplets: list[list[int]], target: list[int]) -> bool:
        best = [0, 0, 0]
        for t in triplets:
            if all(v <= goal for v, goal in zip(t, target)):
                best = [max(a, b) for a, b in zip(best, t)]
        return best == target
```

- Time: O(n)
- Space: O(1)

## Match each position

The merge does not need to be built: it equals `target` exactly when, for each position, some safe
entry holds the target value there.

```python
class Solution:
    def mergeTriplets(self, triplets: list[list[int]], target: list[int]) -> bool:
        x, y, z = target
        first = second = third = False
        for a, b, c in triplets:
            if a <= x and b <= y and c <= z:
                first = first or a == x
                second = second or b == y
                third = third or c == z
        return first and second and third
```

- Time: O(n)
- Space: O(1)
