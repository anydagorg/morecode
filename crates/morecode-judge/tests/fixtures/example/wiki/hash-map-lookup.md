+++
title = "Hash map lookup"
topics = ["Arrays & Hashing"]
+++

Remember what you have seen in a `dict`, and each question about the past takes constant time.

## When to reach for it

You compare every element with the ones before it. When the input is sorted,
[two pointers](wiki:two-pointers) need no extra memory.

![Comparing every pair, and looking each number up](visuals/pairs-or-lookups.json)

## Template

```python
seen: dict[int, int] = {}
for i, x in enumerate(nums):
    if wanted(x) in seen:
        return seen[wanted(x)], i
    seen[x] = i
```

## Remembering answers

![Measuring the height of a tree, bottom-up](visuals/tree-height.json)

![What children report, and what parents hand down](visuals/up-and-down.json)

![Finding how far each friend is from A](visuals/fewest-steps.json)

![Filling a table with the fewest coins for each amount from 0 to 6](visuals/fewest-coins.json)

![The calls made by ways(5)](visuals/repeated-calls.json)

![Filling a table for the longest common subsequence of ace and abcde](visuals/common-letters.json)

## Remembering for others

A cache is a hash map that many servers share.

![A read that misses the cache](visuals/cache-miss.json)

![What a read costs, and which key goes](visuals/read-times.json)

![Which server a key belongs to](visuals/key-ring.json)

## Points on a plane

![A line fitted to points, and the gaps between them](visuals/fit-gaps.json)

![Gradient descent down a bowl, seen from above](visuals/bowl.json)

![Two groups, a boundary and the side each has](visuals/two-sides.json)

![k-means finding three clusters](visuals/k-means.json)

## Grids of numbers

![A filter sliding over an image](visuals/slide-filter.json)

![How much each word looks at the others, with and without a mask](visuals/attention.json)

![A one-hot row times a table picks a row](visuals/look-up.json)

> **More detail.**
>
> - The same words are a plain quote to a reader that cannot fold them.
