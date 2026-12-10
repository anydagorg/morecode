## Hint 1

Exploring every path from the start is exponential. A greedy rule does it in O(n) time and O(1) space.

## Hint 2

Work backwards. Call the last position the goal: which earlier positions can reach it?

## Hint 3

Walking from the end, whenever a position can reach the goal, make it the new goal. You can get there if the goal ends at `0`.
