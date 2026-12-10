class Solution:
    def minCostClimbingStairs(self, cost: list[int]) -> int:
        before, here = 0, 0
        for i in range(2, len(cost) + 1):
            before, here = here, min(here + cost[i - 1], before + cost[i - 2])
        return here
