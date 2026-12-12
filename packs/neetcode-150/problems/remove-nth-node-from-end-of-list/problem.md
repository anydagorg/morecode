You get the first node `head` of a singly linked list and a number `n`. Counting backwards from the
tail, where the last node is number 1, take node number `n` out of the list. Return the head of
what remains, which is `None` when nothing does.

A list is written below as its values from head to tail; `[]` is the empty list (`None`).

## Examples

**Example 1**

```
Input: head = [5, 8, 13, 21, 34], n = 4
Output: [5, 13, 21, 34]
```

The fourth node from the back holds `8`.

**Example 2**

```
Input: head = [6, 7, 9], n = 3
Output: [7, 9]
```

Here the node to remove is the head itself.

**Example 3**

```
Input: head = [4], n = 1
Output: []
```

## Constraints

- The list has `size` nodes, with `1 <= size <= 30`.
- `0 <= Node.val <= 100`
- `1 <= n <= size`
