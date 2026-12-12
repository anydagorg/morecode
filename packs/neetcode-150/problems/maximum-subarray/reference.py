class Solution:
    def maxSubArray(self, nums: list[int]) -> int:
        best = current = nums[0]
        for x in nums[1:]:
            current = max(current + x, x)
            best = max(best, current)
        return best
