## Hint 1

The answer is `False` exactly when two meetings overlap. Comparing every pair finds that, in O(n²).

## Hint 2

Put the meetings in order of their start times. Which meetings can the current one clash with now?

## Hint 3

After sorting, it is enough to compare each meeting with the next one: the next must not start
before the current one ends.
