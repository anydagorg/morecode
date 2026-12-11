A staircase has one toll per step: `cost[i]` is what you pay to leave step `i`. Having paid, you
move up either one step or two.

You may begin on step `0` or on step `1` for free. The goal is the landing just past the last step.
Return the least you have to pay to get there.

## Examples

**Example 1**

```
Input: cost = [3, 8, 2]
Output: 5
```

Start on step 0, pay 3 and jump to step 2, then pay 2 to reach the landing.

**Example 2**

```
Input: cost = [5, 1, 6, 1, 7, 1]
Output: 3
```

Starting on step 1 and always moving two steps pays only the three tolls of 1.

**Example 3**

```
Input: cost = [4, 4]
Output: 4
```

## Constraints

- `2 <= len(cost) <= 1000`
- `0 <= cost[i] <= 999`
