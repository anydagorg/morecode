+++
title = "Palindromes"
topics = ["1-D Dynamic Programming"]
order = 4
problems = ["longest-palindromic-substring", "palindromic-substrings"]
+++

A palindrome reads the same both ways. Take its first and last letter away and the rest is still a
palindrome. So turn that around: start in the middle and grow, one letter on each side.

![Growing a palindrome from each centre of abbac](visuals/palindrome-centres.json)

It is the same idea as in the rest of this topic, a larger answer built on a smaller one. Starting
from the centre, the smaller answer is the one you have just found, so no table is needed.

## Use it when

- The question is about **substrings** that are palindromes: the longest, or how many.

For the question "is this whole text a palindrome?", walk in from both ends with [two
pointers](wiki:from-both-ends).

To cut a text into palindromes in every way, use [backtracking](wiki:subsets). If letters may be
left out, two places name a smaller problem: see [2-D dynamic
programming](wiki:2-d-dynamic-programming).

## Template

```python
def widest(s: str, left: int, right: int) -> tuple[int, int]:
    """The first and last index of the largest palindrome with this centre."""
    while left >= 0 and right < len(s) and s[left] == s[right]:
        left -= 1
        right += 1
    return left + 1, right - 1  # the last step was one too far


def longest_palindrome(s: str) -> str:
    best = ""
    for i in range(len(s)):
        for right in (i, i + 1):  # the centre is a letter, or between two
            first, last = widest(s, i, right)
            best = max(best, s[first : last + 1], key=len)
    return best


def count_palindromes(s: str) -> int:
    total = 0
    for i in range(len(s)):
        for right in (i, i + 1):
            first, last = widest(s, i, right)
            total += (last - first + 2) // 2  # one for each step outwards
    return total
```

Both with the text of the animation:

```python example
longest_palindrome("abbac")  # "abba"
count_palindromes("abbac")  # 7: five letters, bb and abba
```

## Cost

**O(n²) time**: there are 2n − 1 centres, and each grows over at most the whole text. O(1) space
besides the answer. Trying every substring instead takes O(n³).

## Common mistakes

- Forgetting the centres between two letters. `abba` has no middle letter.
- Returning `left` and `right` as the loop leaves them. They are one step too far on both sides.
- Looking for the longest common part of the text and its reverse. For `abcdba` that finds `ab`,
  which is no palindrome.
