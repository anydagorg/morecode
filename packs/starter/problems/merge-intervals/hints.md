## Hint 1

Sort the intervals by start. Aim for O(n log n) time.

## Hint 2

Once sorted, a new interval overlaps the previous one when its start is at most the previous end.

## Hint 3

Keep an output list. For each interval, compare it with the last one in the output.

## Hint 4

If they overlap, extend that last end to the larger of the two ends; otherwise append the interval.
