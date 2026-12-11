Points on a grid are collected one at a time. For a query point, count the squares it would form
with three of the collected points.

A square here has a positive area and sides parallel to the x and y axes.

Write the class `DetectSquares`:

- `DetectSquares()` creates an empty collection.
- `add(point)` adds the point `[x, y]` to it. The same point may be added several times, and each
  copy counts on its own.
- `count(point)` returns the number of ways to pick three points of the collection that form such a
  square together with `point`. The query point is not added.

## Examples

**Example 1**

```
Input: calls = [["add", [1, 1]], ["add", [4, 1]], ["add", [4, 4]], ["count", [1, 4]], ["count", [2, 2]]]
Output: [null, null, null, 1, 0]
```

Each call's result, in order; `null` for the calls that return nothing. With `[1, 4]` the three
points make a square of side `3`.

**Example 2**

```
Input: calls = [["add", [0, 0]], ["add", [0, 2]], ["add", [2, 0]], ["add", [2, 0]], ["count", [2, 2]]]
Output: [null, null, null, null, 2]
```

`[2, 0]` was added twice, so the same square can be picked in two ways.

**Example 3**

```
Input: calls = [["add", [3, 3]], ["add", [5, 3]], ["add", [3, 5]], ["add", [5, 5]], ["count", [3, 3]], ["count", [4, 4]]]
Output: [null, null, null, null, 1, 0]
```

A query point may be one already added: the other three corners come from the collection.

## Constraints

- `point` is `[x, y]`, with `0 <= x, y <= 1000`.
- At most `3000` calls in total.
