Design a stack that, besides pushing, popping and reading its top, can tell its smallest element at
any moment. Every operation takes O(1) time.

Write the class `MinStack`:

- `MinStack()` creates an empty stack.
- `push(val)` puts `val` on top of the stack.
- `pop()` removes the top element.
- `top()` returns the top element.
- `getMin()` returns the smallest element in the stack.

## Examples

**Example 1**

```
Input: calls = [["push", -2], ["push", 0], ["push", -3], ["getMin"], ["pop"], ["top"], ["getMin"]]
Output: [null, null, null, -3, null, 0, -2]
```

Each call's result, in order; `null` for the calls that return nothing. After the pop, the stack
holds `-2` and `0`.

## Constraints

- `-2^31 <= val <= 2^31 - 1`
- `pop`, `top` and `getMin` are only called on a non-empty stack.
- At most `3 * 10^4` calls.
