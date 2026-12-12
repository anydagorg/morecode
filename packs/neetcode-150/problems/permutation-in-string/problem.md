You are given two strings of lowercase letters, `s1` and `s2`. Is some rearrangement of the letters
of `s1` hiding inside `s2` as a run of consecutive characters?

Return `True` if `s2` has a substring made of exactly the letters of `s1`, each used as many times as
it occurs in `s1`, in any order. Otherwise return `False`.

## Examples

**Example 1**

```
Input: s1 = "abc", s2 = "xxcabyy"
Output: true
```

The substring `"cab"` uses the letters of `"abc"`.

**Example 2**

```
Input: s1 = "aab", s2 = "abbcabcb"
Output: false
```

No three consecutive characters hold two `a`s and one `b`.

**Example 3**

```
Input: s1 = "hello", s2 = "he"
Output: false
```

`s2` is too short to contain all of `s1`.

## Constraints

- `1 <= len(s1), len(s2) <= 10^4`
- `s1` and `s2` contain only lowercase English letters.
