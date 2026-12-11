You are given a string `s`. Find the longest contiguous piece of it that reads the same forwards
and backwards, and return that piece.

If several pieces tie for the greatest length, any one of them is accepted.

## Examples

**Example 1**

```
Input: s = "xyzzyq"
Output: "yzzy"
```

**Example 2**

```
Input: s = "abacdc"
Output: "aba"
```

`"cdc"` is just as long, so it is accepted too.

**Example 3**

```
Input: s = "7G2"
Output: "7"
```

No two characters match, so every single character is a longest palindrome.

## Constraints

- `1 <= len(s) <= 1000`
- `s` contains only English letters and digits.
- Uppercase and lowercase letters are different characters.
