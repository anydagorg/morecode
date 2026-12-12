class Solution:
    def partition(self, s: str) -> list[list[str]]:
        return cuts(s, lambda piece: piece == piece[::-1])
