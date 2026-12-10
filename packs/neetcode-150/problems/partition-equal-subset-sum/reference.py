class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        total = sum(nums)
        if total % 2:
            return False
        half = total // 2
        reachable = [False] * (half + 1)
        reachable[0] = True
        for x in nums:
            for s in range(half, x - 1, -1):
                reachable[s] = reachable[s] or reachable[s - x]
        return reachable[half]
