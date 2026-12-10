## Hint 1

A route can be used as soon as the water covers its highest cell. So you are looking for the route
whose highest cell is as low as possible.

## Hint 2

For a fixed time `t`, a flood fill tells you whether the corner is reachable. Reachability only
improves as `t` grows, so you can binary search on `t`.

## Hint 3

Or use Dijkstra's algorithm, where the cost of a path is the highest cell on it: always expand the
lowest cell on the border of what you have reached.
