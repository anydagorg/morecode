Given a string `s`, return the length of the longest run of consecutive characters in which no
character appears twice.

## Examples

**Example 1**

```
Input: s = "abcabcbb"
Output: 3
```

`"abc"` is the longest such run.

**Example 2**

```
Input: s = "bbbbb"
Output: 1
```

**Example 3**

```
Input: s = "pwwkew"
Output: 3
```

`"wke"` counts; `"pwke"` does not, because it is not consecutive.

## Constraints

- `0 <= len(s) <= 5 * 10^4`
- `s` is made of letters, digits, punctuation and spaces.
