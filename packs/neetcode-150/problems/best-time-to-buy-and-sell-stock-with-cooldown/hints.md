## Hint 1

Think of each day as a decision: buy, sell, or do nothing. Which of these are allowed depends on
very little about the past.

## Hint 2

Describe a situation by the day and whether you currently hold a share. A recursive function over
those two values explores every legal choice.

## Hint 3

The rest day needs no extra state: after selling on day `i`, continue directly from day `i + 2`.

## Hint 4

There are only about `2n` different situations, so remember each answer, or fill them in from the
last day back to the first.
