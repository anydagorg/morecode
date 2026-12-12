Cut the string `s` into consecutive pieces so that no letter shows up in two different pieces. Make
as many pieces as that rule allows.

Joined back together in order, the pieces must give `s` again. Return their lengths, from left to
right.

## Examples

**Example 1**

```
Input: s = "xyxzzywvwv"
Output: [6, 4]
```

The pieces are `"xyxzzy"` and `"wvwv"`.

**Example 2**

```
Input: s = "abcd"
Output: [1, 1, 1, 1]
```

**Example 3**

```
Input: s = "kmmmk"
Output: [5]
```

The `k` at both ends keeps the whole string in one piece.

## Constraints

- `1 <= len(s) <= 500`
- `s` consists of lowercase English letters.
