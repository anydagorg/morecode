class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        counts: dict[str, int] = {}
        left = most = 0
        for right, c in enumerate(s):
            counts[c] = counts.get(c, 0) + 1
            most = max(most, counts[c])
            # `most` never goes down: only a higher count can give a longer window.
            if right - left + 1 - most > k:
                counts[s[left]] -= 1
                left += 1
        return len(s) - left
