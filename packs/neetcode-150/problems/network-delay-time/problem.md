A network has `n` machines, numbered `1` to `n`. Each entry `[u, v, w]` of `times` is a one-way
link: a message leaving machine `u` reaches machine `v` after `w` units of time.

Machine `k` broadcasts a message at time 0, and every machine forwards it along all of its outgoing
links as soon as it arrives. Return the time at which the last machine first receives it, or `-1`
if some machine never does.

## Examples

**Example 1**

```
Input: times = [[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1]], n = 4, k = 1
Output: 4
```

Machine 3 hears it at time 1, machine 2 at time 3 (through 3) and machine 4 at time 4.

**Example 2**

```
Input: times = [[1, 2, 5], [3, 2, 1]], n = 3, k = 1
Output: -1
```

No link leads into machine 3.

**Example 3**

```
Input: times = [[2, 1, 7], [2, 3, 0]], n = 3, k = 2
Output: 7
```

## Constraints

- `1 <= k <= n <= 100`
- `1 <= len(times) <= 6000`
- `len(times[i]) == 3`
- `1 <= u, v <= n` and `u != v`
- `0 <= w <= 100`
- No two links go from the same `u` to the same `v`.
