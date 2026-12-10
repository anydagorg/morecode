The string `s` is made of `(`, `)` and `*`. Every `*` is a wildcard that you may turn into `(`,
into `)`, or remove altogether, choosing separately for each one.

Return `True` if some choice leaves a properly balanced string of parentheses: each `(` is paired
with its own `)` further to the right, and no parenthesis is left over. Otherwise return `False`.

## Examples

**Example 1**

```
Input: s = "(*(*))"
Output: true
```

Removing both stars leaves `(())`.

**Example 2**

```
Input: s = "**))"
Output: true
```

Turn both stars into `(`.

**Example 3**

```
Input: s = "*("
Output: false
```

Nothing to the right of the `(` can close it.

## Constraints

- `1 <= len(s) <= 100`
- Every character of `s` is `(`, `)` or `*`.
