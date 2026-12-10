Each entry of `points` is a pair `[x, y]`, a location on a flat plane. Pick out the `k` locations
that lie nearest to the origin `[0, 0]`, measuring distance in a straight line, so that a point is
`sqrt(x² + y²)` away.

Return those `k` points. Their order in the result does not matter, but each point must keep its
coordinates as `[x, y]`.

## Examples

**Example 1**

```
Input: points = [[3, 4], [1, -2], [-6, 0]], k = 1
Output: [[1, -2]]
```

The squared distances are 25, 5 and 36.

**Example 2**

```
Input: points = [[5, 5], [-1, 0], [2, 2], [0, -4]], k = 2
Output: [[-1, 0], [2, 2]]
```

**Example 3**

```
Input: points = [[7, -3], [0, 0]], k = 2
Output: [[7, -3], [0, 0]]
```

With `k` equal to the number of points, all of them are returned.

## Constraints

- `1 <= k <= len(points) <= 10^4`
- `-10^4 <= x, y <= 10^4`
- The set of `k` nearest points is unique: no point left out is as close as one that is chosen.
