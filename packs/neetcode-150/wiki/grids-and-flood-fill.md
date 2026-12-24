+++
title = "Grids and flood fill"
topics = ["Graphs"]
order = 1
problems = [
  "number-of-islands",
  "clone-graph",
  "max-area-of-island",
  "surrounded-regions",
  "pacific-atlantic-water-flow",
]
+++

Start on one square and spread to every neighbour of the same kind, until there is nothing new. What
you have then is the whole area.

![Measuring the two islands of a grid](visuals/flood-fill.json)

## Why no square is counted twice

![Every square of land starting a flood, beside one flood for each island](visuals/graphs-one-set.json)

The walk through the grid and the flood share one set of seen squares. So an island starts a flood
only once, at its first square: **O(rows × columns) time and space**.

> **More detail.**
>
> Each square is added once, and looked at from at most four sides.

## Use it when

- You count areas, or need the size of one.
- You ask what can be reached from somewhere, in a grid or in any other graph.
- You have to visit a whole graph once, for instance to copy it.

> **More detail.**
>
> To copy a graph, use a dictionary from each node to its copy in place of the set.
>
> A flood says whether you can get there, and nothing about how fast. For the shortest way, see
> [Fewest steps](wiki:fewest-steps).

## Start from the other end

"Is this area enclosed?" is hard to ask of each area, and easy to ask of the edge. Begin where the
answer is known.

![A flood from the edge of a board shows which areas are enclosed](visuals/from-the-edge.json)

It works for water that runs down to the sea as well: start at the sea and go **up**.

## Template

`neighbours` is the rule of your problem, such as the sides that are land.

```python
def sides(grid: list[list], r: int, c: int):
    """The squares above, below, to the left and to the right."""
    for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]):
            yield nr, nc


def flood(starts, neighbours) -> set:
    """Everything that can be reached from `starts`."""
    seen = set(starts)
    waiting = list(seen)
    while waiting:
        for other in neighbours(waiting.pop()):
            if other not in seen:
                seen.add(other)  # now, not when it is taken
                waiting.append(other)
    return seen
```

The two islands of the animation, one flood for each:

```python example
def islands(grid: list[list[int]]) -> list[int]:
    """The size of each island of ones."""

    def land(square):
        return [(r, c) for r, c in sides(grid, *square) if grid[r][c]]

    seen, sizes = set(), []
    for r in range(len(grid)):
        for c in range(len(grid[0])):
            if grid[r][c] and (r, c) not in seen:  # a new one
                island = flood([(r, c)], land)
                seen |= island
                sizes.append(len(island))
    return sizes


islands([[1, 1, 1, 0, 1], [0, 1, 0, 0, 1], [1, 1, 0, 0, 0]])  # [6, 2]
```

> **More detail.**
>
> `neighbours` can also give the sides that are not lower, or the nodes in a list. With several
> starts, the result is all that any of them reaches.

## Common mistakes

![A square that waits twice, beside one that was marked when it was put in](visuals/graphs-marked-late.json)

- A negative index. `grid[-1]` is no error in Python: it is the last row.
- Recursion on a large grid goes too deep for Python. A list of waiting squares has no such limit.
- Joining squares that only touch at a corner, when the problem counts four sides.

> **More detail.**
>
> In the picture `a` and `d` are both neighbours of `c`. Marked too late, it is added by each of them.
>
> An island of 300 × 300 squares can be 90,000 calls deep, far more than Python allows.
