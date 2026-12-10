## Brute force

Try each pump as the start and drive the lap, stopping as soon as the tank would go below zero.

```python
class Solution:
    def canCompleteCircuit(self, gas: list[int], cost: list[int]) -> int:
        n = len(gas)
        for start in range(n):
            tank = 0
            for step in range(n):
                i = (start + step) % n
                tank += gas[i] - cost[i]
                if tank < 0:
                    break
            else:
                return start
        return -1
```

- Time: O(n²)
- Space: O(1)

## Greedy

A lap needs at least as much fuel as it burns, so if `sum(gas) < sum(cost)` the answer is `-1`.

Otherwise scan once, keeping the fuel in the tank since the candidate start. If it drops below
zero after pump `i`, every pump from the candidate to `i` fails too: starting there you would have
had no more fuel at that point. So the candidate becomes `i + 1`. The last candidate is the answer,
because the surplus it collects up to the end covers the shortfall of the part before it.

```python
class Solution:
    def canCompleteCircuit(self, gas: list[int], cost: list[int]) -> int:
        if sum(gas) < sum(cost):
            return -1
        start = tank = 0
        for i in range(len(gas)):
            tank += gas[i] - cost[i]
            if tank < 0:
                start = i + 1
                tank = 0
        return start
```

- Time: O(n)
- Space: O(1)
