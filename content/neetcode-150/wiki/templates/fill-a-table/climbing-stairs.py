class Solution:
    def climbStairs(self, n: int) -> int:
        return count_ways(n, [1, 2])
