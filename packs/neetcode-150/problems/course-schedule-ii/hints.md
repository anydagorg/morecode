## Hint 1

Draw the courses as nodes, with an arrow from each prerequisite to the course that needs it. What
shape in that picture makes the task impossible?

## Hint 2

An order that follows every arrow is a topological order. It exists exactly when the graph has no
cycle.

## Hint 3

Count each course's unfinished prerequisites. Any course with a count of zero can be taken now;
taking it lowers the counts of the courses it unlocks. If you run out before taking them all, there
is a cycle.
