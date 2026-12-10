## Search downhill from every cell

From each cell, walk to neighbours that are not higher and note whether the walk touches a Pacific
side and an Atlantic side. This is simple, but each of the `m · n` cells may explore the whole
grid.

- Time: O((m · n)²)
- Space: O(m · n)

## Search uphill from the oceans

Turn the question around. Starting from all the cells on an ocean's sides, move only to neighbours
that are the same height or higher: those are exactly the cells whose water can flow back the same
way. One search per ocean, then keep the cells found by both.

```python
class Solution:
    def pacificAtlantic(self, heights: list[list[int]]) -> list[list[int]]:
        rows, cols = len(heights), len(heights[0])

        def climb(shore: list[tuple[int, int]]) -> set[tuple[int, int]]:
            reached = set(shore)
            stack = list(reached)
            while stack:
                r, c = stack.pop()
                for x, y in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                    if (
                        0 <= x < rows
                        and 0 <= y < cols
                        and (x, y) not in reached
                        and heights[x][y] >= heights[r][c]
                    ):
                        reached.add((x, y))
                        stack.append((x, y))
            return reached

        pacific = climb([(0, c) for c in range(cols)] + [(r, 0) for r in range(rows)])
        atlantic = climb(
            [(rows - 1, c) for c in range(cols)] + [(r, cols - 1) for r in range(rows)]
        )
        return [[r, c] for r, c in pacific & atlantic]
```

- Time: O(m · n)
- Space: O(m · n)
