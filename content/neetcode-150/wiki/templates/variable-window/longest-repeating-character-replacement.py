class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        return longest_valid(s, lambda window: window.total() - max(window.values()) <= k)
