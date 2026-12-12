## Hint 1

The number of rooms you need is the largest number of meetings that are ever running at the same
moment.

## Hint 2

That number only changes when a meeting starts or ends. Walk through those moments in time order,
counting up and down.

## Hint 3

Sort the start times and the end times separately. For each start, if the earliest end not yet used
is at or before it, that room can be reused; otherwise a new room is needed.
