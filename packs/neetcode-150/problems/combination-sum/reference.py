class Solution:
    def combinationSum(self, candidates: list[int], target: int) -> list[list[int]]:
        ordered = sorted(candidates)
        found: list[list[int]] = []
        chosen: list[int] = []

        def extend(start: int, remaining: int) -> None:
            if remaining == 0:
                found.append(chosen.copy())
                return
            for i in range(start, len(ordered)):
                if ordered[i] > remaining:
                    break
                chosen.append(ordered[i])
                extend(i, remaining - ordered[i])
                chosen.pop()

        extend(0, target)
        return found
