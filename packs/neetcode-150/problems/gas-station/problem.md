A ring road has `n` fuel pumps, numbered `0` to `n - 1`. Pump `i` gives you `gas[i]` units of fuel,
and driving from it to the next pump burns `cost[i]` units. After pump `n - 1` comes pump `0`.

Your car's tank has no size limit and is empty when you set off. Choose a pump to start at, fill up
there, and drive clockwise, filling up at each pump you reach. Return the index of the starting
pump from which you can complete one full lap without ever running short, or `-1` if no pump works.

## Examples

**Example 1**

```
Input: gas = [3, 1, 6, 2], cost = [4, 2, 3, 2]
Output: 2
```

Starting at pump 2, the fuel left after each leg is 3, 3, 2 and 1.

**Example 2**

```
Input: gas = [2, 2, 2], cost = [3, 1, 3]
Output: -1
```

The pumps give 6 units in total and a lap burns 7.

**Example 3**

```
Input: gas = [5], cost = [5]
Output: 0
```

## Constraints

- `n == len(gas) == len(cost)`
- `1 <= n <= 10^5`
- `0 <= gas[i], cost[i] <= 10^4`
- If some pump works, it is the only one that does.
