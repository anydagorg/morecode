## Compare with every car ahead

A car leads a fleet exactly when it needs strictly more time than every car that starts ahead of it.
Check this directly for each car.

```python
class Solution:
    def carFleet(self, target: int, position: list[int], speed: list[int]) -> int:
        cars = [(p, (target - p) / s) for p, s in zip(position, speed)]
        return sum(all(time > other for q, other in cars if q > p) for p, time in cars)
```

- Time: O(n²)
- Space: O(n)

## Sort and stack

Go through the cars from the one nearest the finish. Push each car's time on a stack; if it is not
larger than the time below it, the car joins that fleet, so pop it again. The stack ends up with one
time per fleet.

```python
class Solution:
    def carFleet(self, target: int, position: list[int], speed: list[int]) -> int:
        stack: list[float] = []
        for start, pace in sorted(zip(position, speed), reverse=True):
            stack.append((target - start) / pace)
            if len(stack) > 1 and stack[-1] <= stack[-2]:
                stack.pop()
        return len(stack)
```

- Time: O(n log n)
- Space: O(n)

## Sort and count

Only the top of that stack is ever read, so remember just that time and count the fleets.

```python
class Solution:
    def carFleet(self, target: int, position: list[int], speed: list[int]) -> int:
        fleets = 0
        slowest = 0.0  # hours the fleet just ahead needs
        for start, pace in sorted(zip(position, speed), reverse=True):
            hours = (target - start) / pace
            if hours > slowest:
                fleets += 1
                slowest = hours
        return fleets
```

Floating-point division is exact enough here: with values up to 10^6, two different times are far
enough apart to stay different, and equal times give the same float.

- Time: O(n log n)
- Space: O(n) for the sorted cars
