`head` is the first node of a singly linked list. Turn every link around, so that the old last node
becomes the first, and return that new first node. For an empty list, return `None`.

A list is written below as its values from head to tail; `[]` is the empty list (`None`).

## Examples

**Example 1**

```
Input: head = [7, 3, 9, 4]
Output: [4, 9, 3, 7]
```

The node holding `4` was the tail and is now the head.

**Example 2**

```
Input: head = [-2, 6]
Output: [6, -2]
```

With two nodes, they simply swap places.

**Example 3**

```
Input: head = []
Output: []
```

## Constraints

- The list has between `0` and `5000` nodes.
- `-5000 <= Node.val <= 5000`
