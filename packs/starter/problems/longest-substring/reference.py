class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        window: set[str] = set()
        left = best = 0
        for right, c in enumerate(s):
            while c in window:
                window.remove(s[left])
                left += 1
            window.add(c)
            best = max(best, right - left + 1)
        return best
