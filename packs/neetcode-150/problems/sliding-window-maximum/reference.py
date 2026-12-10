from collections import deque


class Solution:
    def maxSlidingWindow(self, nums: list[int], k: int) -> list[int]:
        maxima: list[int] = []
        candidates: deque[int] = deque()  # indices; their values never increase
        for i, x in enumerate(nums):
            while candidates and nums[candidates[-1]] < x:
                candidates.pop()
            candidates.append(i)
            if candidates[0] <= i - k:
                candidates.popleft()
            if i >= k - 1:
                maxima.append(nums[candidates[0]])
        return maxima
