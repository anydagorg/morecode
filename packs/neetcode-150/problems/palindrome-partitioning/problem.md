Cut the string `s` into consecutive, non-empty pieces so that each piece reads the same forwards
and backwards. Return every possible way of doing that.

Each way is the list of its pieces from left to right, so that joining them gives `s` again. The
ways themselves may be returned in any order.

## Examples

**Example 1**

```
Input: s = "noon"
Output: [["n", "o", "o", "n"], ["n", "oo", "n"], ["noon"]]
```

**Example 2**

```
Input: s = "xxy"
Output: [["x", "x", "y"], ["xx", "y"]]
```

**Example 3**

```
Input: s = "abc"
Output: [["a", "b", "c"]]
```

Single letters always read the same both ways, so there is at least one way for any string.

## Constraints

- `1 <= len(s) <= 16`
- `s` consists of lowercase English letters.
