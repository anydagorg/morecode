## Hint 1

All the rotten oranges spread at the same time. Which kind of graph search visits cells in order of
their distance from the start?

## Hint 2

Use a breadth-first search that starts from every rotten orange at once, and process it one level
at a time: each level is a minute.

## Hint 3

Count the fresh oranges first and lower the count as they rot. If it is not zero when the search
runs out, return `-1`.
