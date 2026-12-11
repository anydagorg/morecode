class Solution:
    def pacificAtlantic(self, heights: list[list[int]]) -> list[list[int]]:
        rows, cols = len(heights), len(heights[0])

        def climb(shore: list[tuple[int, int]]) -> set[tuple[int, int]]:
            """The cells whose water reaches `shore`, found by walking uphill from it."""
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
