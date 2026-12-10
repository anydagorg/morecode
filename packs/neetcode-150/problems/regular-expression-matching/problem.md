Write a small pattern matcher. You are given a text `s` and a pattern `p`, which is made of
lowercase letters and two special symbols:

- `.` stands for any one character.
- `*` says that the symbol just before it may be repeated any number of times, including not at
  all. So `x*` matches nothing, `x`, `xx` and so on, and `.*` matches any text.

Return `True` if the pattern describes all of `s`, from the first character to the last, and
`False` otherwise. A match of only a part of `s` does not count.

## Examples

**Example 1**

```
Input: s = "abbbc", p = "ab*c"
Output: true
```

`b*` stands for the three `b`s.

**Example 2**

```
Input: s = "abc", p = "a.*d"
Output: false
```

`.*` can cover `bc`, but the pattern then still needs a `d`.

**Example 3**

```
Input: s = "cat", p = "c.t*s*"
Output: true
```

The `.` is the `a`, `t*` is one `t`, and `s*` matches nothing.

## Constraints

- `1 <= len(s) <= 20`
- `1 <= len(p) <= 20`
- Every character of `s` is a lowercase English letter.
- Every character of `p` is such a letter, a `.` or a `*`.
- Every `*` follows a letter or a `.`, so `p` does not start with `*` and has no two in a row.
