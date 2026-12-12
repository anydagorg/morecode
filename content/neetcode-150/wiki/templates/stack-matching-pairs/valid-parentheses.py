class Solution:
    def isValid(self, s: str) -> bool:
        return closers(s) is not None
