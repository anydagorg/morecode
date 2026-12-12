## Hint 1

Searching from every empty room for its nearest gate repeats the same walks many times. Could you
search in the other direction?

## Hint 2

Start one breadth-first search from all the gates at once. It reaches rooms in order of their
distance to the closest gate.

## Hint 3

A room that still holds `2147483647` has not been visited: give it its neighbour's distance plus
one and add it to the queue. Walls and filled rooms are skipped.
