class Solution:
    def letterCombinations(self, digits: str) -> list[str]:
        if not digits:
            return []
        keys = {
            "2": "abc",
            "3": "def",
            "4": "ghi",
            "5": "jkl",
            "6": "mno",
            "7": "pqrs",
            "8": "tuv",
            "9": "wxyz",
        }
        result: list[str] = []

        def backtrack(i: int, word: str) -> None:
            if i == len(digits):
                result.append(word)
                return
            for letter in keys[digits[i]]:
                backtrack(i + 1, word + letter)

        backtrack(0, "")
        return result
