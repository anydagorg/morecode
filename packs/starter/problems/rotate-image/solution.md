## Layer by layer

Rotate the outer ring by moving four cells at a time, then the ring inside it, and so on.

- Time: O(n²)
- Space: O(1)

## Reverse the rows, then transpose

A clockwise quarter turn equals reversing the row order and then mirroring across the main diagonal.

```python
class Solution:
    def rotate(self, matrix: list[list[int]]) -> None:
        matrix.reverse()
        for r in range(len(matrix)):
            for c in range(r + 1, len(matrix)):
                matrix[r][c], matrix[c][r] = matrix[c][r], matrix[r][c]
```

- Time: O(n²)
- Space: O(1)
