class Solution:
    def longestPalindrome(self, s: str) -> str:
        start, length = 0, 1
        for centre in range(len(s)):
            for left, right in ((centre, centre), (centre, centre + 1)):
                while left >= 0 and right < len(s) and s[left] == s[right]:
                    left -= 1
                    right += 1
                if right - left - 1 > length:
                    start, length = left + 1, right - left - 1
        return s[start : start + length]
