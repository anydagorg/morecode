## Hint 1

Treat airports as nodes and tickets as directed edges. You need a walk that starts at `"JFK"` and
uses every edge exactly once.

## Hint 2

Trying destinations in alphabetical order and backtracking from dead ends works, but can take very
long. Notice that a place where you get stuck while tickets remain has to be the end of the trip.

## Hint 3

Use Hierholzer's algorithm: always take the smallest unused ticket, and add an airport to the
answer only once it has no tickets left. Reverse the answer at the end.
