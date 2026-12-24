+++
title = "Palindromes"
topics = ["1-D Dynamic Programming"]
order = 4
problems = ["longest-palindromic-substring", "palindromic-substrings"]
+++

A palindrome reads the same both ways. Start in the middle and grow, one letter on each side.

![Growing a palindrome from each centre of abbac](visuals/palindrome-centres.json)

## Why it grows from the middle

![A middle that differs spoils every wider piece, and a right one needs only its two new letters compared](visuals/dp1-broken-middle.json)

Each step is one comparison. There are 2n − 1 centres, and each grows over at most the whole text:
**O(n²) time**. Trying every substring instead takes O(n³). The space is O(1) besides the answer.

> **More detail.**
>
> Take the first and last letter of a palindrome away and the rest is still a palindrome. Growing
> turns that around.
>
> It is the same idea as in the rest of this topic, a larger answer built on a smaller one. Starting
> from the centre, the smaller answer is the one you have just found, so no table is needed.

## Use it when

- The question asks for the **longest substring** that is a palindrome.
- It asks **how many** substrings are palindromes.
- The letters must be next to each other. None may be left out.

> **More detail.**
>
> For the question "is this whole text a palindrome?", walk in from both ends with [two
> pointers](wiki:from-both-ends).
>
> To cut a text into palindromes in every way, use [backtracking](wiki:subsets). If letters may be
> left out, two places name a smaller problem: see [2-D dynamic
> programming](wiki:2-d-dynamic-programming).

## Template

`widest` grows from one centre. The other two call it for every centre.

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

## Common mistakes

![A centre on a letter finds one letter of abba, and one between two letters finds all four](visuals/dp1-between-letters.json)

- Returning `left` and `right` as the loop leaves them. They are one step too far on both sides.
- Looking for the longest common part of the text and its reverse.

> **More detail.**
>
> For `abcdba`, the longest common part of the text and its reverse is `ab`, which is no palindrome.
