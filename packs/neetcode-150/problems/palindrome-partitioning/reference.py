class Solution:
    def partition(self, s: str) -> list[list[str]]:
        result: list[list[str]] = []
        pieces: list[str] = []

        def backtrack(start: int) -> None:
            if start == len(s):
                result.append(pieces.copy())
                return
            for end in range(start + 1, len(s) + 1):
                piece = s[start:end]
                if piece == piece[::-1]:
                    pieces.append(piece)
                    backtrack(end)
                    pieces.pop()

        backtrack(0)
        return result
