class Solution:
    def findTargetSumWays(self, nums: list[int], target: int) -> int:
        total, odd = divmod(sum(nums) + target, 2)
        return 0 if odd or total < 0 else ways_once(nums, total)
