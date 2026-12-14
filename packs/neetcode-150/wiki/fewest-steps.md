+++
title = "Fewest steps"
topics = ["Graphs"]
order = 2
problems = ["walls-and-gates", "rotting-oranges", "word-ladder"]
+++

Visit the nodes in the order of their distance: first all that are one step away, then all that are
two away. The first time you reach a node is then the shortest way to it.

![The fewest changes of one letter from cat to every other word](visuals/word-steps.json)

A queue gives that order by itself. What is found from a node at distance 2 joins the back, behind
everything at distance 2 that is already in line. So a node at distance 3 never comes too early.

This is **breadth-first search**. Going deep first also reaches every node, but maybe by a long way
round.

## Use it when

- The question asks for the fewest moves, changes or minutes, and each costs the same.
- Something spreads from many places at the same time.
- You look for the nearest thing of some kind.

When steps have different costs, see [Cheapest route](wiki:cheapest-route). If you only need to know
whether there is a way, a [flood fill](wiki:grids-and-flood-fill) is enough.

## Many starts at once

To find the distance to the **nearest** gate, don't start from each room. Put all the gates in the
queue at the beginning, each with distance 0. They spread side by side, and each room is reached
first by the gate nearest to it.

## Template

```python
from collections import deque


def distances(starts, neighbours) -> dict:
    """The fewest steps from any of `starts` to each node that can be reached."""
    steps = {start: 0 for start in starts}
    queue = deque(steps)
    while queue:
        node = queue.popleft()
        for other in neighbours(node):
            if other not in steps:  # the first way is the shortest
                steps[other] = steps[node] + 1
                queue.append(other)
    return steps
```

The dictionary is also the set of seen nodes. `neighbours` may work the neighbours out when it is
asked. For words, try each letter in each place and keep what is in the word list: with 5,000 words
that is far less than comparing all pairs.

Here are the words of the animation, with their neighbours worked out when asked:

```python example
words = ["cat", "cut", "cot", "hut", "dot", "cog", "dog"]


def one_letter_away(word: str) -> list[str]:
    def changes(other: str) -> int:
        return sum(x != y for x, y in zip(word, other))

    return [other for other in words if changes(other) == 1]


distances(["cat"], one_letter_away)["dog"]  # 3: by cot, then dot or cog
```

## Cost

**O(V + E) time**, O(V) space: each node joins the queue once. In a grid, both are
O(rows × columns).

## Common mistakes

- `pop()` in place of `popleft()`. That takes the newest first, and the distances come out too long.
- Running one search from each start. With many starts that is O(V²).
- Counting the nodes of the way when the steps are asked for, or the other way round. From `cat` to
  `dog` it is 3 steps and 4 words.
- Forgetting what was never reached. It has no entry, and often decides the answer.
