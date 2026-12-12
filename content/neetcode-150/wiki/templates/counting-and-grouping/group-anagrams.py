class Solution:
    def groupAnagrams(self, strs: list[str]) -> list[list[str]]:
        return group_by(strs, lambda word: "".join(sorted(word)))
