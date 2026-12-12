## Simulation with a visited set

Walk one cell at a time. Keep going in the current direction, and turn clockwise when the next cell
is outside the grid or already read.

```python
class Solution:
    def spiralOrder(self, matrix: list[list[int]]) -> list[int]:
        m, n = len(matrix), len(matrix[0])
        seen: set[tuple[int, int]] = set()
        result: list[int] = []
        r = c = 0
        dr, dc = 0, 1
        for _ in range(m * n):
            result.append(matrix[r][c])
            seen.add((r, c))
            nr, nc = r + dr, c + dc
            if not (0 <= nr < m and 0 <= nc < n) or (nr, nc) in seen:
                dr, dc = dc, -dr
                nr, nc = r + dr, c + dc
            r, c = nr, nc
        return result
```

- Time: O(m·n)
- Space: O(m·n) for the visited set

## Shrinking boundaries

Keep the bounds of the part not yet read. Each turn of the loop reads the top row, the right column,
the bottom row and the left column, moving each bound inwards after its side. Before the last two
sides, check that something is left, so a lone row or column is not read twice.

```python
class Solution:
    def spiralOrder(self, matrix: list[list[int]]) -> list[int]:
        result: list[int] = []
        top, bottom = 0, len(matrix)
        left, right = 0, len(matrix[0])
        while top < bottom and left < right:
            result.extend(matrix[top][left:right])
            top += 1
            for r in range(top, bottom):
                result.append(matrix[r][right - 1])
            right -= 1
            if top < bottom and left < right:
                for c in range(right - 1, left - 1, -1):
                    result.append(matrix[bottom - 1][c])
                bottom -= 1
                for r in range(bottom - 1, top - 1, -1):
                    result.append(matrix[r][left])
                left += 1
        return result
```

- Time: O(m·n)
- Space: O(1) beyond the result
