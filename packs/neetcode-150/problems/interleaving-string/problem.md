You are given three strings `s1`, `s2` and `s3`. Decide whether `s3` is a merge of the other two:
every character of `s1` and of `s2` appears in `s3` exactly once, the characters taken from `s1`
are still in their original order, and so are those taken from `s2`.

Return `True` if `s3` can be built this way, and `False` otherwise.

## Examples

**Example 1**

```
Input: s1 = "abc", s2 = "xy", s3 = "axbyc"
Output: true
```

Take `a` from `s1`, `x` from `s2`, `b` from `s1`, `y` from `s2` and `c` from `s1`.

**Example 2**

```
Input: s1 = "abc", s2 = "xy", s3 = "abyxc"
Output: false
```

In `s2` the `x` comes before the `y`, but `s3` has them the other way round.

**Example 3**

```
Input: s1 = "", s2 = "code", s3 = "code"
Output: true
```

## Constraints

- `0 <= len(s1), len(s2) <= 100`
- `0 <= len(s3) <= 200`
- All three strings contain only lowercase English letters.
