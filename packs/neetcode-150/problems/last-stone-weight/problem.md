You have a collection of stones, and `stones[i]` is how much stone `i` weighs. Play this game for as
long as at least two stones remain:

- Take out the two heaviest and crash them into each other.
- If they weigh the same, both crumble to nothing.
- If not, the lighter one crumbles and the heavier one survives, now weighing the difference between
  the two. It goes back into the collection.

Return the weight of the stone left at the end, or `0` if none is left.

## Examples

**Example 1**

```
Input: stones = [2, 10, 6, 3, 8]
Output: 1
```

10 and 8 leave a 2. Next 6 and 3 leave a 3, then 3 and 2 leave a 1, and finally 2 and 1 leave a 1.

**Example 2**

```
Input: stones = [5, 5]
Output: 0
```

**Example 3**

```
Input: stones = [9]
Output: 9
```

## Constraints

- `1 <= len(stones) <= 30`
- `1 <= stones[i] <= 1000`
