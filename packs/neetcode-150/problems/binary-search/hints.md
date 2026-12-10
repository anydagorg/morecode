## Hint 1

Scanning from the left works, but ignores that the list is sorted. What does one look at the
middle element tell you?

## Hint 2

If the middle value is smaller than `target`, everything to its left is smaller too, so that half
can be thrown away. The same holds the other way round.

## Hint 3

Keep the two ends of the range that may still hold `target`. Halve it until you hit the value or
the range becomes empty.
