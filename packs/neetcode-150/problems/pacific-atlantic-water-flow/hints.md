## Hint 1

Searching downhill from every cell to see which oceans it reaches works, but repeats the same walks
again and again. Could you search from the oceans instead?

## Hint 2

Go backwards: start on the cells along an ocean's sides and step to neighbours that are at least as
high. Every cell you reach can send its water to that ocean.

## Hint 3

Do one such search for each ocean, keeping a set of reached cells. The answer is the intersection
of the two sets.
