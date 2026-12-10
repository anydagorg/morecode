Two strings `s` and `t` are anagrams when one can be turned into the other just by reordering its
letters: every letter appears the same number of times in both.

Return `True` if `s` and `t` are anagrams, and `False` otherwise.

## Examples

**Example 1**

```
Input: s = "listen", t = "silent"
Output: true
```

Both use `e`, `i`, `l`, `n`, `s` and `t` once each.

**Example 2**

```
Input: s = "cat", t = "cut"
Output: false
```

`t` has a `u` where `s` has an `a`.

**Example 3**

```
Input: s = "aabb", t = "abbb"
Output: false
```

The two strings use the same letters, but not the same number of times.

## Constraints

- `1 <= len(s), len(t) <= 5 * 10^4`
- `s` and `t` contain only lowercase English letters.
