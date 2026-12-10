## Repeated removal

Delete `()`, `[]` and `{}` until nothing changes; the string is valid if it ends up empty.

- Time: O(n²)
- Space: O(n)

## Stack

Push each opening bracket. For a closing bracket, the top of the stack must be its partner; pop it.
The string is valid if every check passes and nothing remains.

```python
class Solution:
    def isValid(self, s: str) -> bool:
        partner = {")": "(", "]": "[", "}": "{"}
        stack: list[str] = []
        for c in s:
            if c not in partner:
                stack.append(c)
            elif not stack or stack.pop() != partner[c]:
                return False
        return not stack
```

- Time: O(n)
- Space: O(n)
