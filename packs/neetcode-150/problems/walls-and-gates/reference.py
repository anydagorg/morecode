from collections import deque


class Solution:
    def wallsAndGates(self, rooms: list[list[int]]) -> None:
        rows, cols = len(rooms), len(rooms[0])
        empty = 2147483647
        queue = deque(
            (r, c) for r in range(rows) for c in range(cols) if rooms[r][c] == 0
        )
        while queue:
            r, c = queue.popleft()
            for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= y < rows and 0 <= x < cols and rooms[y][x] == empty:
                    rooms[y][x] = rooms[r][c] + 1
                    queue.append((y, x))
