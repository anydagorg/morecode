`list1` and `list2` are the heads of two linked lists, each sorted in non-decreasing order. Splice
their nodes together into one sorted linked list and return its head.

A list is written below as its values from head to tail; `[]` is the empty list (`None`).

## Examples

**Example 1**

```
Input: list1 = [2, 5, 9], list2 = [1, 5, 6]
Output: [1, 2, 5, 5, 6, 9]
```

**Example 2**

```
Input: list1 = [], list2 = []
Output: []
```

**Example 3**

```
Input: list1 = [], list2 = [4]
Output: [4]
```

## Constraints

- Each list has between `0` and `50` nodes.
- `-100 <= Node.val <= 100`
- Both lists are sorted in non-decreasing order.
