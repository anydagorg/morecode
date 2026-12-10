You are given two strings `s` and `t`. A substring of `s` (a stretch of neighbouring characters)
*covers* `t` when it holds every character of `t` at least as many times as `t` does. So if `t`
has two `a`s, the substring needs two `a`s or more. The order of the characters does not matter,
and uppercase and lowercase letters are different characters.

Return the shortest substring of `s` that covers `t`, or the empty string `""` if none does.

The input is always such that the answer is unique.

## Examples

**Example 1**

```
Input: s = "XAYBZCAB", t = "ABC"
Output: "CAB"
```

`"AYBZC"` and `"BZCA"` also cover `t`, but are longer.

**Example 2**

```
Input: s = "banana", t = "nn"
Output: "nan"
```

**Example 3**

```
Input: s = "abc", t = "aA"
Output: ""
```

`s` has no uppercase `A`.

## Constraints

- `1 <= len(s), len(t) <= 10^5`
- `s` and `t` contain only uppercase and lowercase English letters.
- If some substring of `s` covers `t`, only one string of the shortest covering length does.

**Follow up:** can you solve it in O(len(s) + len(t)) time?
