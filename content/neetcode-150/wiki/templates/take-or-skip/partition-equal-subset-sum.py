class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        half, odd = divmod(sum(nums), 2)
        return not odd and half in reachable(nums, half)
