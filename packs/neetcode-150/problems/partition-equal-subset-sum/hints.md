## Hint 1

If the total is odd the answer is no. Otherwise one group fixes the other, so you only need to know
whether some elements add up to half the total.

## Hint 2

For each element you either take it or leave it. Many different choices lead to the same running
sum, so remember which sums are possible rather than which elements made them.

## Hint 3

Keep a boolean list over the sums `0` to half. For each element, update it from the largest sum
downwards so the element is used at most once.
