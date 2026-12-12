class Solution:
    def longestConsecutive(self, nums: list[int]) -> int:
        values = set(nums)
        longest = 0
        for x in values:
            if x - 1 not in values:
                end = x + 1
                while end in values:
                    end += 1
                longest = max(longest, end - x)
        return longest
