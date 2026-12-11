Build a stack that can also tell you, at any moment, the smallest value it holds.

Write the class `MinStack`:

- `MinStack()` creates an empty stack.
- `push(val)` puts `val` on top.
- `pop()` removes the value on top.
- `top()` returns the value on top, leaving it there.
- `getMin()` returns the smallest value anywhere in the stack.

Every method should take constant time.

## Examples

**Example 1**

```
Input: calls = [["push", 5], ["push", 2], ["push", 7], ["getMin"], ["pop"], ["top"], ["pop"], ["getMin"]]
Output: [null, null, null, 2, null, 2, null, 5]
```

Each call's result, in order; `null` for the calls that return nothing. Once `2` is removed, the
smallest value is `5` again.

**Example 2**

```
Input: calls = [["push", -1], ["push", -1], ["pop"], ["getMin"], ["top"]]
Output: [null, null, null, -1, -1]
```

Removing one of two equal minimums leaves the other.

**Example 3**

```
Input: calls = [["push", 3], ["getMin"], ["push", 4], ["getMin"], ["push", 0], ["top"], ["getMin"]]
Output: [null, 3, null, 3, null, 0, 0]
```

## Constraints

- `-2^31 <= val <= 2^31 - 1`
- `pop`, `top` and `getMin` are only called on a stack that is not empty.
- At most `3 * 10^4` calls in total.
