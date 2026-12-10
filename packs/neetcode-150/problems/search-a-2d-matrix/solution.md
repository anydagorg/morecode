## Brute force

Look at every cell.

- Time: O(m * n)
- Space: O(1)

## Staircase search

Start at the top-right cell. A value above `target` rules out its column, so step left; a value
below it rules out its row, so step down. This only needs rows and columns to be sorted, so it does
not use everything this grid promises.

```python
class Solution:
    def searchMatrix(self, matrix: list[list[int]], target: int) -> bool:
        row, column = 0, len(matrix[0]) - 1
        while row < len(matrix) and column >= 0:
            if matrix[row][column] > target:
                column -= 1
            elif matrix[row][column] < target:
                row += 1
            else:
                return True
        return False
```

- Time: O(m + n)
- Space: O(1)

## Binary search over the flattened grid

Because each row starts above the end of the previous one, reading the grid row by row gives one
sorted sequence. Binary search the positions `0` to `m * n - 1`, turning a position into a cell
with a division and a remainder. Nothing is actually copied.

```python
class Solution:
    def searchMatrix(self, matrix: list[list[int]], target: int) -> bool:
        columns = len(matrix[0])
        low, high = 0, len(matrix) * columns - 1
        while low <= high:
            mid = (low + high) // 2
            value = matrix[mid // columns][mid % columns]
            if value < target:
                low = mid + 1
            elif value > target:
                high = mid - 1
            else:
                return True
        return False
```

- Time: O(log(m * n))
- Space: O(1)

Searching first for the row and then within it costs O(log m + log n), which is the same bound.
