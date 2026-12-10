class Solution:
    def subsetsWithDup(self, nums: list[int]) -> list[list[int]]:
        nums.sort()
        result: list[list[int]] = []
        chosen: list[int] = []

        def backtrack(start: int) -> None:
            result.append(chosen.copy())
            for i in range(start, len(nums)):
                if i > start and nums[i] == nums[i - 1]:
                    continue
                chosen.append(nums[i])
                backtrack(i + 1)
                chosen.pop()

        backtrack(0)
        return result
