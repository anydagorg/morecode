You get a grid of letters `board` and a string `word`. Decide whether `word` can be spelled along a
path through the grid: begin on any cell, and for each following letter step to the cell directly
above, below, left or right. A path may not use the same cell twice.

Upper and lower case letters are different letters. Return `True` if such a path exists and `False`
if there is none.

## Examples

**Example 1**

```
Input: board = [["m", "a", "z"], ["x", "p", "e"]], word = "maze"
Output: true
```

Go right twice from the `m`, then down to the `e`.

**Example 2**

```
Input: board = [["p", "y", "x"], ["o", "t", "h"], ["n", "q", "k"]], word = "python"
Output: false
```

The letters `pyth` can be traced, but no `o` touches that `h`.

**Example 3**

```
Input: board = [["g", "o"]], word = "gog"
Output: false
```

The only `g` cannot be used a second time.

## Constraints

- `1 <= len(board), len(board[0]) <= 6`
- Every row of `board` has the same length.
- `1 <= len(word) <= 15`
- `board` and `word` contain only upper and lower case English letters.
