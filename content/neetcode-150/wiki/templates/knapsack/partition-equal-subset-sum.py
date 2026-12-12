class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        half, odd = divmod(sum(nums), 2)
        return not odd and ways_once(nums, half) > 0
