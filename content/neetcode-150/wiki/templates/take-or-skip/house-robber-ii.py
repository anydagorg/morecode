class Solution:
    def rob(self, nums: list[int]) -> int:
        if len(nums) == 1:
            return nums[0]
        return max(best_total(nums[1:]), best_total(nums[:-1]))
