class Solution:
    def combinationSum2(self, candidates: list[int], target: int) -> list[list[int]]:
        return groups(candidates, target)
