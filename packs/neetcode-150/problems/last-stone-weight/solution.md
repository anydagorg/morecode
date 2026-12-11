## Sort on every turn

Sort, pop the two largest, and append the difference if it is not zero.

```python
class Solution:
    def lastStoneWeight(self, stones: list[int]) -> int:
        stones = sorted(stones)
        while len(stones) > 1:
            difference = stones.pop() - stones.pop()
            if difference:
                stones.append(difference)
                stones.sort()
        return stones[0] if stones else 0
```

- Time: O(n² log n)
- Space: O(n)

## Max-heap

A heap gives the largest weight in O(log n) and takes the leftover back just as cheaply. `heapq`
keeps the smallest item on top, so push the weights with their signs flipped.

```python
from heapq import heapify, heappop, heappush


class Solution:
    def lastStoneWeight(self, stones: list[int]) -> int:
        heap = [-weight for weight in stones]
        heapify(heap)
        while len(heap) > 1:
            first = -heappop(heap)
            second = -heappop(heap)
            if first != second:
                heappush(heap, second - first)
        return -heap[0] if heap else 0
```

- Time: O(n log n)
- Space: O(n)

Since weights are small whole numbers, counting how many stones have each weight and sweeping from
heaviest to lightest also works, in O(n + w) for a largest weight w.
