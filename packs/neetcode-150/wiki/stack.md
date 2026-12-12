+++
title = "Stack"
topics = ["Stack"]
overview = "Last on, first off"
problems = [
  "valid-parentheses",
  "min-stack",
  "evaluate-reverse-polish-notation",
  "daily-temperatures",
  "car-fleet",
  "generate-parentheses",
  "largest-rectangle-in-histogram",
]
+++

Last in, first out: what you opened or postponed most recently is dealt with first. A Python list
is the stack (`append`, `pop`, `stack[-1]`).

## Signals

- Things nest: brackets, expressions, paths, undo.
- For each element you need the **next or previous greater (or smaller)** one.
- Items wait until a later item settles them.

## Template

```python
def balanced(text: str) -> bool:
    closes = {")": "(", "]": "[", "}": "{"}
    stack: list[str] = []
    for c in text:
        if c not in closes:
            stack.append(c)
        elif not stack or stack.pop() != closes[c]:
            return False
    return not stack


def next_greater_index(nums: list[int]) -> list[int]:
    answer = [-1] * len(nums)
    waiting: list[int] = []  # indices, their values never increasing
    for i, x in enumerate(nums):
        while waiting and nums[waiting[-1]] < x:
            answer[waiting.pop()] = i
        waiting.append(i)
    return answer
```

The second is a **monotonic stack**: what remains on it stays in order, so one comparison with the
top tells you whether anything is settled.

## Cost

Each element is pushed and popped at most once, so the nested loop is still **O(n) time**, with
O(n) space.

## Common mistakes

- Reading `stack[-1]` or popping an empty stack.
- Forgetting what is left on the stack at the end: unmatched brackets, elements with no answer.
- Pushing values when you need distances or widths. Push indices.
- `<` against `<=` with equal values: decide which of two equals settles the other.
- Truncating division: `int(a / b)` rounds towards zero, `a // b` rounds down.
