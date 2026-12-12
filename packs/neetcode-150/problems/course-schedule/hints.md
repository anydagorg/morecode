## Hint 1

Draw each course as a node and each pair as an arrow. What shape in this drawing makes it
impossible to finish?

## Hint 2

You can finish exactly when the directed graph has no cycle. A depth-first search that notices it
has come back to a course on its current path has found one.

## Hint 3

Or work forwards: take any course with nothing left to wait for, cross it off, and see which courses
that frees. If courses remain and none is free, there is a cycle.
