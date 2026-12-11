## Hint 1

Comparing every pair of values works, but takes O(n²) time. Can you tell whether a value is a
repeat without looking at all the others?

## Hint 2

Sorting puts equal values next to each other, which gives O(n log n). For O(n), remember the
values you have already seen in a structure with constant-time lookups.

## Hint 3

Walk the list with a set. If the current value is already in it, you have found a repeat;
otherwise add it.
