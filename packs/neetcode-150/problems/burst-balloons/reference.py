class Solution:
    def maxCoins(self, nums: list[int]) -> int:
        values = [1, *nums, 1]
        n = len(values)
        # best[i][j]: the most coins from popping every balloon strictly between i and j.
        best = [[0] * n for _ in range(n)]
        for width in range(2, n):
            for i in range(n - width):
                j = i + width
                for k in range(i + 1, j):
                    # k is popped last, when only i and j are left around it.
                    coins = best[i][k] + values[i] * values[k] * values[j] + best[k][j]
                    best[i][j] = max(best[i][j], coins)
        return best[0][n - 1]
