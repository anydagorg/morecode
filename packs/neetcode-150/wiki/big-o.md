+++
title = "Big-O at a glance"
topics = []
order = 1
+++

What the everyday Python operations cost, for lists of `n` items. Averages for `dict` and `set`.

## Reading the constraints

The size of the input hints at the cost the problem expects. Python manages around ten million
simple steps a second.

| `n` up to about | Aim for |
|---|---|
| 10 | O(n!) |
| 20 | O(2ⁿ) |
| 200 | O(n³) |
| 5,000 | O(n²) |
| 1,000,000 | O(n log n) or O(n) |
| more | O(log n) or O(1) |

## list

| Operation | Cost |
|---|---|
| `a[i]`, `a[i] = x`, `len(a)` | O(1) |
| `a.append(x)`, `a.pop()` | O(1) amortised |
| `a.pop(0)`, `a.insert(0, x)`, `del a[i]` | O(n) |
| `x in a`, `a.index(x)`, `a.count(x)` | O(n) |
| `a[i:j]`, `a.copy()` | O(length of the copy) |
| `min(a)`, `max(a)`, `sum(a)`, `a.reverse()` | O(n) |

## dict and set

| Operation | Cost |
|---|---|
| lookup, insert, delete, `x in s` | O(1) average, O(n) at worst |
| building from n items | O(n) |
| `s \| t` | O(len(s) + len(t)) |
| `s & t` | O(len of the smaller) |

## deque

| Operation | Cost |
|---|---|
| `append`, `appendleft`, `pop`, `popleft` | O(1) |
| `d[i]` in the middle, `x in d` | O(n) |

## heapq

| Operation | Cost |
|---|---|
| `heapify(a)` | O(n) |
| `heappush`, `heappop` | O(log n) |
| `a[0]`, the smallest | O(1) |
| `nsmallest(k, a)`, `nlargest(k, a)` | O(n log k) |

## Sorting and searching

| Operation | Cost |
|---|---|
| `sorted(a)`, `a.sort()` | O(n log n), O(n) if already sorted; stable |
| `bisect_left`, `bisect_right` | O(log n) |
| `insort` | O(n), because the list shifts |

## Strings

Strings cannot be changed, so each slice or concatenation copies. Build with `"".join(parts)`
(O(total length)) rather than `+=` in a loop, which can cost O(n²).

## Space

Count what you create: copies, slices, the cache, and the recursion stack (one frame per level).
