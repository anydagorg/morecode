`head` is the first node of a singly linked list. Somewhere along it, the links may loop: the last
node's `next` can point back to an earlier node (or to itself), so that walking the list never
ends. Return `True` when the list has such a loop, and `False` when walking it reaches `None`.

A list is written below as its values from head to tail. One with a loop is written as
`{"values": [...], "pos": p}`: the last node links back to the node at index `p`, counted from `0`.
Your method receives only `head`, never `p`. `[]` is the empty list (`None`).

## Examples

**Example 1**

```
Input: head = {"values": [5, 8, 2, 7], "pos": 1}
Output: true
```

The node holding `7` links back to the node holding `8`.

**Example 2**

```
Input: head = {"values": [4, 9], "pos": 0}
Output: true
```

The two nodes point at each other.

**Example 3**

```
Input: head = [6, 1, 3]
Output: false
```

## Constraints

- The list has between `0` and `10^4` nodes.
- `-10^5 <= Node.val <= 10^5`
- Values may repeat, so two nodes with the same value are not the same node.
