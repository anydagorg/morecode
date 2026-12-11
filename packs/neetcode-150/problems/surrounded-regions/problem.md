The rectangular `board` is filled with the letters `"X"` and `"O"`. Cells holding `"O"` that touch
along a side make up a region.

A region is **enclosed** when none of its cells lies on the outer edge of the board. Flip every
cell of every enclosed region to `"X"`, and leave all other cells as they are. Change `board`
itself: the method returns nothing, and the judge looks at `board` after the call.

## Examples

**Example 1**

```
Input: board = [["X", "X", "X", "X"], ["X", "O", "O", "X"], ["X", "X", "X", "O"], ["X", "O", "X", "X"]]
Output: [["X", "X", "X", "X"], ["X", "X", "X", "X"], ["X", "X", "X", "O"], ["X", "O", "X", "X"]]
```

The pair in the middle is enclosed. The other two `"O"` cells sit on the edge and stay.

**Example 2**

```
Input: board = [["X", "O", "X"], ["X", "O", "X"], ["X", "X", "X"]]
Output: [["X", "O", "X"], ["X", "O", "X"], ["X", "X", "X"]]
```

The region reaches the top edge, so its inner cell stays too.

**Example 3**

```
Input: board = [["O"]]
Output: [["O"]]
```

## Constraints

- `1 <= len(board), len(board[0]) <= 200`
- Every row has the same length.
- `board[r][c]` is `"X"` or `"O"`.
