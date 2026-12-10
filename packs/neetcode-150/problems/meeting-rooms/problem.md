Your diary lists meetings as `[start, end]` pairs of times, in no particular order. You can only be
in one meeting at a time, but a meeting that starts exactly when another ends is no problem.

Return `True` if you can attend every meeting from beginning to end, and `False` otherwise.

## Examples

**Example 1**

```
Input: intervals = [[9, 12], [13, 15], [12, 13]]
Output: true
```

The three meetings follow one another with no overlap.

**Example 2**

```
Input: intervals = [[14, 18], [8, 10], [17, 19]]
Output: false
```

The meeting starting at 17 begins before the one starting at 14 is over.

**Example 3**

```
Input: intervals = []
Output: true
```

## Constraints

- `0 <= len(intervals) <= 10^4`
- `len(intervals[i]) == 2`
- `0 <= start < end <= 10^6`
