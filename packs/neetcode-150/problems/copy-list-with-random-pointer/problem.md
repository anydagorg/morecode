Each node of a linked list has, besides `next`, a second pointer `random` that leads to any node of
the same list, or to `None`.

Return a **deep copy** of the list that starts at `head`: a new list with as many nodes, holding the
same values in the same order, where each new node's `random` points to the new node matching the
original's target. No pointer of the copy may lead to a node of the original list.

A list is written as one `[val, random]` pair per node, from the head on. `random` is the position,
counting from `0`, of the node it points to, or `null`. `[]` is the empty list (`None`).

## Examples

**Example 1**

```
Input: head = [[4, null], [9, 0], [1, 1]]
Output: [[4, null], [9, 0], [1, 1]]
```

The copy looks exactly like the original: the second node's `random` is the copy of the first node,
and the third's is the copy of the second.

**Example 2**

```
Input: head = [[5, 2], [5, 2], [5, 0]]
Output: [[5, 2], [5, 2], [5, 0]]
```

Values repeat, so a value does not say which node `random` means. Two nodes may share a target, and
it may lie further down the list.

**Example 3**

```
Input: head = []
Output: []
```

## Constraints

- The list has between `0` and `1000` nodes.
- `-10^4 <= Node.val <= 10^4`
- Every `random` is `None` or a node of the list.
