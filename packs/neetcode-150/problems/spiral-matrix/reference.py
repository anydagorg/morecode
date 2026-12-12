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
