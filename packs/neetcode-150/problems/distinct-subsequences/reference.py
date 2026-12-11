class Solution:
    def numDistinct(self, s: str, t: str) -> int:
        m, n = len(s), len(t)
        # ways[i][j]: how often the first j characters of t occur in the first i of s.
        ways = [[1] + [0] * n for _ in range(m + 1)]
        for i, a in enumerate(s, 1):
            for j, b in enumerate(t, 1):
                ways[i][j] = ways[i - 1][j]
                if a == b:
                    ways[i][j] += ways[i - 1][j - 1]
        return ways[m][n]
