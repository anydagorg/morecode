class Solution:
    def removeDuplicates(self, nums: list[int]) -> int:
        return keep_at_most(nums, 1)
