class Solution:
    def wordBreak(self, s: str, wordDict: list[str]) -> bool:
        words = set(wordDict)
        longest = max(map(len, words))
        # cut[i] says whether the first i characters can be cut into words.
        cut = [True] + [False] * len(s)
        for end in range(1, len(s) + 1):
            for start in range(max(0, end - longest), end):
                if cut[start] and s[start:end] in words:
                    cut[end] = True
                    break
        return cut[-1]
