class Solution:
    def wordBreak(self, s: str, wordDict: list[str]) -> bool:
        return can_split(s, wordDict)
