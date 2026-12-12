## Backtracking

Each digit is one level of a decision tree, and each letter on its key is one branch. A leaf, with
a letter chosen for every digit, is one word.

```python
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
```

- Time: O(n · 4^n)
- Space: O(n) besides the output

## Iteration

Start with one empty word and, digit by digit, extend every word so far with each letter of the
key.

```python
class Solution:
    def letterCombinations(self, digits: str) -> list[str]:
        if not digits:
            return []
        keys = ["abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"]
        result = [""]
        for digit in digits:
            result = [word + letter for word in result for letter in keys[int(digit) - 2]]
        return result
```

- Time: O(n · 4^n)
- Space: O(n · 4^n) for the output
