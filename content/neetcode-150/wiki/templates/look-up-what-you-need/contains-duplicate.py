class Solution:
    def containsDuplicate(self, nums: list[int]) -> bool:
        return not all_different(nums)
