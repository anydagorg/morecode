class Solution:
    def minDistance(self, word1: str, word2: str) -> int:
        m, n = len(word1), len(word2)
        # cost[i][j]: the edits turning the first i characters of word1 into the first j of word2.
        cost = [[0] * (n + 1) for _ in range(m + 1)]
        cost[0] = list(range(n + 1))
        for i, a in enumerate(word1, 1):
            cost[i][0] = i
            for j, b in enumerate(word2, 1):
                if a == b:
                    cost[i][j] = cost[i - 1][j - 1]
                else:
                    cost[i][j] = 1 + min(
                        cost[i - 1][j], cost[i][j - 1], cost[i - 1][j - 1]
                    )
        return cost[m][n]
