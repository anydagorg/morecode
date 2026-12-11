Each entry `[x, y]` of `points` is a distinct location on an integer grid. Laying a cable between
two of them costs their Manhattan distance, `|x1 - x2| + |y1 - y2|`.

Choose which pairs to cable so that every point can be reached from every other one, directly or
through other points, and return the smallest total cost that achieves this.

## Examples

**Example 1**

```
Input: points = [[0, 0], [1, 3], [4, 1], [5, 5]]
Output: 14
```

Cables from `[0, 0]` to `[1, 3]` (4), from `[0, 0]` to `[4, 1]` (5) and from `[4, 1]` to
`[5, 5]` (5) link all four points.

**Example 2**

```
Input: points = [[-2, -2], [2, 2], [2, -2]]
Output: 8
```

**Example 3**

```
Input: points = [[7, 9]]
Output: 0
```

A single point needs no cable.

## Constraints

- `1 <= len(points) <= 1000`
- `len(points[i]) == 2`
- `-10^6 <= x, y <= 10^6`
- No two points are the same.
