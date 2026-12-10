Using `n` opening brackets `(` and `n` closing brackets `)`, how many different strings can you write
in which the brackets match up properly? Build them all.

A string is well formed when every `)` closes an earlier `(` that is still open, and nothing is left
open at the end. Return a list holding each well-formed string of length `2 * n` exactly once. The
order of the list does not matter.

## Examples

**Example 1**

```
Input: n = 2
Output: ["(())", "()()"]
```

**Example 2**

```
Input: n = 1
Output: ["()"]
```

**Example 3**

```
Input: n = 3
Output: ["((()))", "(()())", "(())()", "()(())", "()()()"]
```

## Constraints

- `1 <= n <= 8`
