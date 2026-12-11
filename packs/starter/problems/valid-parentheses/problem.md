The string `s` holds only the brackets `()`, `[]` and `{}`. Decide whether it is properly nested:
every opening bracket is closed by a bracket of the same kind, brackets close in the reverse order
in which they opened, and every closing bracket has an opening one.

## Examples

**Example 1**

```
Input: s = "{[]}()"
Output: true
```

**Example 2**

```
Input: s = "([)]"
Output: false
```

The `[` is still open when `)` arrives.

**Example 3**

```
Input: s = "(("
Output: false
```

## Constraints

- `1 <= len(s) <= 10^4`
- `s` consists of the characters `()[]{}` only.
