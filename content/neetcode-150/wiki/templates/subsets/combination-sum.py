class Solution:
    def combinationSum(self, candidates: list[int], target: int) -> list[list[int]]:
        return groups(candidates, target, reuse=True)
