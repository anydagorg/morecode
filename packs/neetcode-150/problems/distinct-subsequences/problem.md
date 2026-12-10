Given two strings `s` and `t`, count in how many ways `t` can be obtained from `s` by deleting
characters. The characters that remain keep their order.

Two ways are different when they keep a different set of positions of `s`, even if the resulting
text is the same. Return `0` if `t` cannot be obtained at all.

## Examples

**Example 1**

```
Input: s = "banana", t = "ban"
Output: 3
```

Keep the `b`, then pick one of these position pairs for `a` and `n`: (1, 2), (1, 4) or (3, 4).

**Example 2**

```
Input: s = "aaaa", t = "aa"
Output: 6
```

Any two of the four positions will do.

**Example 3**

```
Input: s = "abc", t = "acb"
Output: 0
```

## Constraints

- `1 <= len(s), len(t) <= 1000`
- `s` and `t` contain only English letters, lowercase or uppercase.
- The answer fits in a signed 32-bit integer.
