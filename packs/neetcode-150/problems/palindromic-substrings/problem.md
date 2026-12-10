You are given a string `s`. Count the contiguous pieces of it that read the same forwards and
backwards, and return that count.

Pieces are counted by where they are, not by their text: two equal pieces that start or end at
different positions count twice. A single character counts as a palindrome.

## Examples

**Example 1**

```
Input: s = "level"
Output: 7
```

The five single letters, `"eve"` and `"level"`.

**Example 2**

```
Input: s = "xyz"
Output: 3
```

Only the single letters qualify.

**Example 3**

```
Input: s = "abba"
Output: 6
```

The four single letters, `"bb"` and `"abba"`.

## Constraints

- `1 <= len(s) <= 1000`
- `s` contains only lowercase English letters.
