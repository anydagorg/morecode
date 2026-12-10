## Reverse the cleaned string

Keep only the letters and digits, lowercased, and compare the result with itself reversed.

```python
class Solution:
    def isPalindrome(self, s: str) -> bool:
        cleaned = "".join(c.lower() for c in s if c.isalnum())
        return cleaned == cleaned[::-1]
```

- Time: O(n)
- Space: O(n)

## Two pointers

Start one pointer at each end. Skip what does not count, compare the two characters in lowercase,
and move both inwards until they meet.

```python
class Solution:
    def isPalindrome(self, s: str) -> bool:
        left, right = 0, len(s) - 1
        while left < right:
            if not s[left].isalnum():
                left += 1
            elif not s[right].isalnum():
                right -= 1
            elif s[left].lower() != s[right].lower():
                return False
            else:
                left += 1
                right -= 1
        return True
```

- Time: O(n)
- Space: O(1)
