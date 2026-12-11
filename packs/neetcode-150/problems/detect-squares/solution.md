## Pick the Diagonal

Take the query `(qx, qy)` and try each stored point `(x, y)` as the corner opposite to it. It can be
one only if it is as far away horizontally as vertically, and not on the same line. The other two
corners are then `(x, qy)` and `(qx, y)`, and the number of ways to pick them is the product of how
often each was added. A copy of the diagonal point is a separate choice, so the list keeps every
point added.

```python
from collections import Counter


class DetectSquares:
    def __init__(self):
        self.points = []
        self.copies = Counter()

    def add(self, point: list[int]) -> None:
        x, y = point
        self.points.append((x, y))
        self.copies[x, y] += 1

    def count(self, point: list[int]) -> int:
        qx, qy = point
        total = 0
        for x, y in self.points:
            if x != qx and abs(x - qx) == abs(y - qy):
                total += self.copies[x, qy] * self.copies[qx, y]
        return total
```

- Time: O(1) per `add`, O(n) per `count`, for `n` points added
- Space: O(n)

## Walk the Query's Column

A square with a corner at the query has another corner straight above or below it. Keep the points
by column. For each point `(qx, y)` of the query's column, the side is `y - qy`, and the square can
lie to the left or to the right.

```python
from collections import Counter, defaultdict


class DetectSquares:
    def __init__(self):
        self.columns = defaultdict(Counter)

    def add(self, point: list[int]) -> None:
        x, y = point
        self.columns[x][y] += 1

    def count(self, point: list[int]) -> int:
        qx, qy = point
        column = self.columns.get(qx, {})
        total = 0
        for y, copies in column.items():
            side = y - qy
            if side == 0:
                continue
            for x in (qx - side, qx + side):
                other = self.columns.get(x)
                if other:
                    total += copies * other[qy] * other[y]
        return total
```

- Time: O(1) per `add`; `count` looks only at the distinct points of one column
- Space: O(n)
