class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        return longest_valid(s, lambda window: len(window) == window.total())
