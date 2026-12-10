## Hint 1

The best rectangle is exactly as tall as one of the bars it covers. So ask, for each bar: how wide
can a rectangle of this height be?

## Hint 2

It stretches left and right until it meets a shorter bar. Finding those two bars by walking outwards
from every bar costs O(n²).

## Hint 3

A stack of bars with increasing heights finds them. When a shorter bar arrives, the taller bars on
top cannot extend any further to the right.

## Hint 4

Store each stacked height with the leftmost index it can reach: when you pop taller bars, the new
bar inherits the start of the last one popped. At the end, the remaining bars reach the right edge.
