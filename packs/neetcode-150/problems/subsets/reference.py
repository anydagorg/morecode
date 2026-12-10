class Solution:
    def subsets(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = []
        chosen: list[int] = []

        def backtrack(i: int) -> None:
            if i == len(nums):
                result.append(chosen.copy())
                return
            chosen.append(nums[i])
            backtrack(i + 1)
            chosen.pop()
            backtrack(i + 1)

        backtrack(0)
        return result
