You are given a string `s` of capital letters and a number `k`. You may pick up to `k` positions
of `s` and overwrite each with any capital letter you like.

After those changes, what is the longest stretch of neighbouring positions that can all hold the
same letter? Return its length.

## Examples

**Example 1**

```
Input: s = "XYYXY", k = 1
Output: 4
```

Changing the `X` at position 3 to `Y` gives `"XYYYY"`, with four `Y`s in a row.

**Example 2**

```
Input: s = "QRSTU", k = 0
Output: 1
```

With no changes allowed, no two neighbours are equal.

**Example 3**

```
Input: s = "MNMN", k = 2
Output: 4
```

Change both `N`s to `M`, or both `M`s to `N`.

## Constraints

- `1 <= len(s) <= 10^5`
- `s` contains only uppercase English letters.
- `0 <= k <= len(s)`
