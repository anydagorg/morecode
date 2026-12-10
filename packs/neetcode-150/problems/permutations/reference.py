class Solution:
    def permute(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = []
        chosen: list[int] = []
        used = [False] * len(nums)

        def backtrack() -> None:
            if len(chosen) == len(nums):
                result.append(chosen.copy())
                return
            for i, x in enumerate(nums):
                if used[i]:
                    continue
                used[i] = True
                chosen.append(x)
                backtrack()
                chosen.pop()
                used[i] = False

        backtrack()
        return result
