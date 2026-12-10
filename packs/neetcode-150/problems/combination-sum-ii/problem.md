You have a list of positive integers `candidates` and a number `target`. Find every combination of
entries from the list whose sum is exactly `target`.

An entry can go into a combination only once, but a value that appears several times in the list
may be used as many times as it appears. Report each combination of values a single time, even if
it can be formed from different positions. The order of the combinations, and of the values inside
them, does not matter.

## Examples

**Example 1**

```
Input: candidates = [4, 2, 5, 2, 1], target = 5
Output: [[1, 2, 2], [1, 4], [5]]
```

Either 2 could pair with the other entries, yet no combination is repeated.

**Example 2**

```
Input: candidates = [6, 6, 6, 6], target = 12
Output: [[6, 6]]
```

**Example 3**

```
Input: candidates = [8, 9], target = 7
Output: []
```

## Constraints

- `1 <= len(candidates) <= 100`
- `1 <= candidates[i] <= 50`
- `1 <= target <= 30`
