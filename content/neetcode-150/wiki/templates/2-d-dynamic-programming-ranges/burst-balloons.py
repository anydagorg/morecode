class Solution:
    def maxCoins(self, nums: list[int]) -> int:
        return best_order(nums)
