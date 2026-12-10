A network of `n` nodes, labelled `1` to `n`, was first wired as a tree: every node reachable from
every other, with no loops. Then one more link was added between two nodes that were not already
linked. You get all `n` links, in the list `edges`, where `[a, b]` joins nodes `a` and `b` in both
directions.

Find a link that can be taken away so that what remains is a tree again. Several links may qualify;
return the one that comes latest in `edges`, written as it appears there.

## Examples

**Example 1**

```
Input: edges = [[1, 2], [2, 3], [1, 3]]
Output: [1, 3]
```

Removing any of the three would work, and `[1, 3]` is listed last.

**Example 2**

```
Input: edges = [[1, 4], [2, 3], [3, 4], [2, 4], [4, 5]]
Output: [2, 4]
```

The loop is `2 - 3 - 4 - 2`. Of its links, `[2, 4]` is the latest; removing `[4, 5]` would cut off
node 5.

**Example 3**

```
Input: edges = [[3, 4], [1, 2], [2, 4], [1, 4], [1, 5]]
Output: [1, 4]
```

## Constraints

- `n == len(edges)`
- `3 <= n <= 1000`
- `len(edges[i]) == 2`
- `1 <= a < b <= n`
- No link is listed twice.
- All `n` nodes are connected.
