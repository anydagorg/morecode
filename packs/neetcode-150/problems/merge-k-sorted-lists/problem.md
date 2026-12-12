`lists` holds `k` linked lists, given by their head nodes, and each of them is already sorted in
non-decreasing order. Combine all their nodes into a single sorted linked list and return its head.
If there are no nodes at all, return `None`.

Below, `lists` is written as one list of values per linked list; `[]` is the empty list (`None`).

## Examples

**Example 1**

```
Input: lists = [[2, 6, 11], [1, 6], [3, 4, 20]]
Output: [1, 2, 3, 4, 6, 6, 11, 20]
```

Both nodes holding `6` are kept.

**Example 2**

```
Input: lists = []
Output: []
```

No lists were given, so the result is empty.

**Example 3**

```
Input: lists = [[], [-4, 0], []]
Output: [-4, 0]
```

## Constraints

- `0 <= k <= 10^4`, where `k = len(lists)`
- Each list has between `0` and `500` nodes.
- `-10^4 <= Node.val <= 10^4`
- Every list is sorted in non-decreasing order.
- The lists have at most `10^4` nodes in total.
