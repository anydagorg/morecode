+++
title = "Hash map lookup"
topics = ["Arrays & Hashing"]
+++

Remember what you have seen in a `dict`, and each question about the past takes constant time.

## When to reach for it

You compare every element with the ones before it. When the input is sorted,
[two pointers](wiki:two-pointers) need no extra memory.

## Template

```python
seen: dict[int, int] = {}
for i, x in enumerate(nums):
    if wanted(x) in seen:
        return seen[wanted(x)], i
    seen[x] = i
```
