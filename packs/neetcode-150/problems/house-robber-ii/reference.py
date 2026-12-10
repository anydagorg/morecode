class Solution:
    def rob(self, nums: list[int]) -> int:
        def row(start: int, end: int) -> int:
            before, best = 0, 0
            for i in range(start, end):
                before, best = best, max(best, before + nums[i])
            return best

        if len(nums) == 1:
            return nums[0]
        return max(row(1, len(nums)), row(0, len(nums) - 1))
