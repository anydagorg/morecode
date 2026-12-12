KEYS = dict(zip("23456789", "abc def ghi jkl mno pqrs tuv wxyz".split()))


class Solution:
    def letterCombinations(self, digits: str) -> list[str]:
        return one_of_each([KEYS[digit] for digit in digits]) if digits else []
