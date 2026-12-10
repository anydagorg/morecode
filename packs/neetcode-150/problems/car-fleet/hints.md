## Hint 1

A car can only be held up by cars ahead of it. In which order should you look at the cars?

## Hint 2

Sort by starting position, nearest to the finish first. For each car, `(target - position) / speed`
is the time it would need with a clear road.

## Hint 3

If a car would need no more time than the fleet just ahead, it catches that fleet and joins it.
Otherwise it never catches up and leads a new fleet.
