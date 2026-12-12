from math import comb


class Solution:
    def uniquePaths(self, m: int, n: int) -> int:
        # A route is m - 1 moves down among m + n - 2 moves in all.
        return comb(m + n - 2, m - 1)
