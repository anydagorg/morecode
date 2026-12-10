A row of balloons carries the numbers in `nums`. You pop them one at a time, in whatever order you
like, until none are left.

Popping a balloon earns coins equal to the product of three numbers: the one on the balloon, and
the ones on its nearest unpopped neighbour on the left and on the right. Where there is no
neighbour on a side, use `1` for that side. Once a balloon is gone, the ones around it become
neighbours of each other.

Return the highest total of coins that any popping order can earn.

## Examples

**Example 1**

```
Input: nums = [2, 4, 3]
Output: 33
```

Pop the 4 (`2 * 4 * 3 = 24`), then the 2 (`1 * 2 * 3 = 6`), then the 3 (`1 * 3 * 1 = 3`).

**Example 2**

```
Input: nums = [7]
Output: 7
```

**Example 3**

```
Input: nums = [5, 0, 5]
Output: 30
```

Pop the 0 first for no coins, so that the two 5s become neighbours: `25`, then `5`.

## Constraints

- `1 <= len(nums) <= 300`
- `0 <= nums[i] <= 100`
