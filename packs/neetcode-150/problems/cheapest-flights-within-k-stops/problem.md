There are `n` cities, numbered `0` to `n - 1`. Each entry `[a, b, price]` of `flights` is a one-way
flight from city `a` to city `b` with that fare.

Find the cheapest way to travel from city `src` to city `dst` while changing planes in at most `k`
intermediate cities, which means taking at most `k + 1` flights. Return its total fare, or `-1` if
no such trip exists.

## Examples

**Example 1**

```
Input: n = 4, flights = [[0, 1, 50], [1, 2, 50], [2, 3, 50], [0, 3, 400], [0, 2, 200]], src = 0, dst = 3, k = 1
Output: 250
```

With one stop the best trip is 0 → 2 → 3. The cheaper trip through 1 and 2 stops twice.

**Example 2**

```
Input: n = 4, flights = [[0, 1, 50], [1, 2, 50], [2, 3, 50], [0, 3, 400], [0, 2, 200]], src = 0, dst = 3, k = 2
Output: 150
```

**Example 3**

```
Input: n = 3, flights = [[0, 1, 20]], src = 0, dst = 2, k = 2
Output: -1
```

## Constraints

- `1 <= n <= 100`
- `0 <= len(flights) <= n * (n - 1) / 2`
- `len(flights[i]) == 3`
- `0 <= a, b < n` and `a != b`
- `1 <= price <= 10^4`
- No two flights go from the same city to the same city.
- `0 <= src, dst, k < n`
- `src != dst`
