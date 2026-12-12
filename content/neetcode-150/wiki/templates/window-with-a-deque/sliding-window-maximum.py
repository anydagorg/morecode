class Solution:
    def maxSlidingWindow(self, nums: list[int], k: int) -> list[int]:
        window = WindowMax()
        found = []
        for right, x in enumerate(nums):
            window.push(x)
            if right >= k:
                window.pop(nums[right - k])
            if right >= k - 1:
                found.append(window.largest())
        return found
