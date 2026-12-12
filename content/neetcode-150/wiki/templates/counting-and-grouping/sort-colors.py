class Solution:
    def sortColors(self, nums: list[int]) -> None:
        nums[:] = in_order(nums, [0, 1, 2])
