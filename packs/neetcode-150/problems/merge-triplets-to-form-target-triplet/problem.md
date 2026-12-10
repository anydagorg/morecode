You have a list `triplets`, whose entries each hold three integers, and a goal `target` that also
holds three integers.

One move picks two different entries, `i` and `j`, and overwrites `triplets[j]` with the larger
value in each of the three positions: `[2, 5, 3]` merged into `[1, 7, 5]` makes it `[2, 7, 5]`.

You may make as many moves as you like, including none. Return `True` if `target` can be made to
appear as an entry of `triplets`, and `False` if it cannot.

## Examples

**Example 1**

```
Input: triplets = [[3, 1, 2], [1, 6, 2], [2, 2, 4], [9, 1, 1]], target = [3, 6, 4]
Output: true
```

Merging the first three entries gives `[3, 6, 4]`. The last entry is never used.

**Example 2**

```
Input: triplets = [[4, 2, 1], [1, 5, 3]], target = [4, 4, 3]
Output: false
```

Only the second entry has a 3 in the last position, and using it brings in a 5 that is too big.

**Example 3**

```
Input: triplets = [[7, 7, 7]], target = [7, 7, 7]
Output: true
```

## Constraints

- `1 <= len(triplets) <= 10^5`
- `len(triplets[i]) == len(target) == 3`
- `1 <= triplets[i][j], target[j] <= 1000`
