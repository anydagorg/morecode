`temperatures[i]` is the temperature measured on day `i`. For each day, work out how long it takes
until a **strictly warmer** day comes along.

Return a list `answer` of the same length, where `answer[i]` is the number of days from day `i` to
the first later day with a higher temperature. If no later day is warmer, put `0` there.

## Examples

**Example 1**

```
Input: temperatures = [64, 68, 66, 66, 71, 60]
Output: [1, 3, 2, 1, 0, 0]
```

Day 1 reads 68, and the next higher reading is 71 on day 4, three days later.

**Example 2**

```
Input: temperatures = [90, 80, 70]
Output: [0, 0, 0]
```

It only gets colder.

**Example 3**

```
Input: temperatures = [50, 50, 50, 51]
Output: [3, 2, 1, 0]
```

An equally warm day does not count.

## Constraints

- `1 <= len(temperatures) <= 10^5`
- `30 <= temperatures[i] <= 100`
