class Solution:
    def findTargetSumWays(self, nums: list[int], target: int) -> int:
        # The number of sign choices that reach each running total.
        ways = {0: 1}
        for x in nums:
            following: dict[int, int] = {}
            for total, count in ways.items():
                for new in (total + x, total - x):
                    following[new] = following.get(new, 0) + count
            ways = following
        return ways.get(target, 0)
