class Solution:
    def checkInclusion(self, s1: str, s2: str) -> bool:
        return has_anagram(s2, s1)
