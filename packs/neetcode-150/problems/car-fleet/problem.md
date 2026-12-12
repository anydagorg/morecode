Several cars drive along a one-lane road toward a finish line at mile `target`. Car `i` sets off from
mile `position[i]` and would like to travel at `speed[i]` miles per hour. All cars start at the same
moment.

Overtaking is impossible. When a faster car reaches the one in front, it slows down and stays right
behind it from then on, so the two move together at the slower speed. Cars moving together like this
form a **fleet**, and a car driving alone also counts as a fleet. Catching up exactly at the finish
line is enough to join.

Return how many fleets cross the finish line.

## Examples

**Example 1**

```
Input: target = 20, position = [2, 14, 8], speed = [6, 2, 3]
Output: 2
```

Alone, the cars would need 3, 3 and 4 hours. The car from mile 14 finishes by itself after 3 hours.
The car from mile 2 catches the slower car from mile 8 on the way, and they arrive together.

**Example 2**

```
Input: target = 10, position = [0, 4], speed = [2, 1]
Output: 1
```

The rear car reaches the other at mile 8.

**Example 3**

```
Input: target = 30, position = [20, 10, 0], speed = [5, 5, 5]
Output: 3
```

With equal speeds, the gaps never close.

## Constraints

- `1 <= len(position) <= 10^5`
- `len(speed) == len(position)`
- `1 <= target <= 10^6`
- `0 <= position[i] < target`
- All values in `position` are different.
- `1 <= speed[i] <= 10^6`
