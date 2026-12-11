class Solution:
    def maxProduct(self, nums: list[int]) -> int:
        best = nums[0]
        high = low = 1
        for x in nums:
            a, b = high * x, low * x
            high = max(x, a, b)
            low = min(x, a, b)
            best = max(best, high)
        return best
