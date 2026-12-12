class Solution:
    def findMin(self, nums: list[int]) -> int:
        return nums[find_cut(nums)]
