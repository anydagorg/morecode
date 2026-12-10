`head` is the first node of a singly linked list with nodes `n0, n1, …, nk`. Rearrange the links so
that the list takes turns between the front and the back: `n0, nk, n1, n(k-1), n2, …` until every
node is used once.

Do it **in place** by re-linking the nodes you were given, without changing the value stored in any
node. The method returns nothing; the judge follows `head` after the call.

A list is written below as its values from head to tail.

## Examples

**Example 1**

```
Input: head = [10, 20, 30, 40]
Output: [10, 40, 20, 30]
```

**Example 2**

```
Input: head = [1, 2, 3, 4, 5, 6, 7]
Output: [1, 7, 2, 6, 3, 5, 4]
```

With an odd number of nodes, the middle one ends up last.

**Example 3**

```
Input: head = [8]
Output: [8]
```

## Constraints

- The list has between `1` and `5 * 10^4` nodes.
- `1 <= Node.val <= 1000`
- Change only the links between nodes, never their values.
