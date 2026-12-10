class Solution:
    def lengthOfLIS(self, nums: list[int]) -> int:
        # O(n²), the classic answer the constraints are sized for: the time limit follows this
        # reference, so the faster binary-search version passes as well.
        longest = [1] * len(nums)
        for i, x in enumerate(nums):
            for j in range(i):
                if nums[j] < x and longest[j] + 1 > longest[i]:
                    longest[i] = longest[j] + 1
        return max(longest)
