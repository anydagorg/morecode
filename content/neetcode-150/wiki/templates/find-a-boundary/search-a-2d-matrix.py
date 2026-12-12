class Solution:
    def searchMatrix(self, matrix: list[list[int]], target: int) -> bool:
        columns = len(matrix[0])
        size = len(matrix) * columns

        def value(i: int) -> int:
            return matrix[i // columns][i % columns]

        i = first_true(0, size, lambda i: value(i) >= target)
        return i < size and value(i) == target
