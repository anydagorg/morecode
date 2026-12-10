## Repeated search

Take the smallest card left in the list, then search for and remove each of the next
`groupSize - 1` values. Every search and removal scans the list.

- Time: O(n²)
- Space: O(n)

## Sorting and counting

If the number of cards is not a multiple of `groupSize`, no split exists. Otherwise the smallest
unused card must start a pile, so go through the cards in sorted order and build each pile from
there, using a count of the cards that remain.

```python
from collections import Counter


class Solution:
    def isNStraightHand(self, hand: list[int], groupSize: int) -> bool:
        if len(hand) % groupSize:
            return False
        count = Counter(hand)
        for x in sorted(hand):
            if count[x]:
                for y in range(x, x + groupSize):
                    if not count[y]:
                        return False
                    count[y] -= 1
        return True
```

- Time: O(n log n)
- Space: O(n)

## Min-heap

Keep the distinct values in a min-heap and always start a pile at its top. A value is popped when
its count reaches zero. If a value runs out while a smaller one remains, some later pile would
have a gap, so the answer is `False`.

```python
import heapq
from collections import Counter


class Solution:
    def isNStraightHand(self, hand: list[int], groupSize: int) -> bool:
        if len(hand) % groupSize:
            return False
        count = Counter(hand)
        values = list(count)
        heapq.heapify(values)
        while values:
            first = values[0]
            for x in range(first, first + groupSize):
                if not count[x]:
                    return False
                count[x] -= 1
                if not count[x]:
                    if x != values[0]:
                        return False
                    heapq.heappop(values)
        return True
```

- Time: O(n log n)
- Space: O(n)
