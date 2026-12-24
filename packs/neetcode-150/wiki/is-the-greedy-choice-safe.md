+++
title = "Is the greedy choice safe?"
topics = ["Greedy"]
order = 2
problems = [
  "maximum-subarray",
  "gas-station",
  "hand-of-straights",
  "merge-triplets-to-form-target-triplet",
]
+++

A greedy rule needs a reason: a good feeling proves nothing. Here is a rule that has one: when the
tank runs dry, drop every start up to here.

![Finding the start of a round trip that never runs out of fuel](visuals/running-dry.json)

## Why every start up to here is out

![A later start has less in the tank, so it runs dry at the same place](visuals/greedy-later-start.json)

Until it runs dry, the tank is never below 0. So starting later, with nothing, can't be better. You
look at each place once: **O(n) time** and O(1) space.

## The example in code

```python example
def first_start(gains: list[int]) -> int | None:
    """Where to start so that the tank never runs dry."""
    if sum(gains) < 0:
        return None  # not enough fuel, wherever you start
    start = tank = 0
    for i, gain in enumerate(gains):
        tank += gain
        if tank < 0:
            start, tank = i + 1, 0  # no start up to here works
    return start


first_start([2, 5, -8, 3, 1, -2])  # 3
```

## Two questions to ask

1. **Can I break it?** Try three or four small numbers, with equal ones and with one that is large.
2. **What would another answer lose by doing as I do?** If it never gets worse, the choice is safe.

The second question has three good answers:

- **Nothing is lost.** A past with a sum below 0 only drags down what comes next, so drop it.
- **Nobody else can do it.** The smallest card can't be in the middle of a run. It has to start one.
- **It does no harm.** One more triplet that is nowhere too large never spoils anything.

> **More detail.**
>
> "Start where you gain most" sounds good, and fails in the animation.
>
> For the second question, take any best answer and change it to make your choice.
>
> The triplets: to reach `[5, 4, 6]` by taking the largest of each place, use every triplet that is
> nowhere too large.

## Use it when

- The next choice seems obvious: which one to take, to drop or to start from.
- You can finish the sentence "this is safe because…".
- You found no small case that breaks the rule.

> **More detail.**
>
> When you can't finish the sentence, compare the choices with [dynamic
> programming](wiki:1-d-dynamic-programming).

## Template

```python
from collections import Counter


def best_sum(nums: list[int]) -> int:
    """The largest sum of neighbours."""
    best = current = nums[0]
    for x in nums[1:]:
        current = max(current, 0) + x  # a past below 0 is not worth keeping
        best = max(best, current)
    return best


def can_group(cards: list[int], size: int) -> bool:
    """Whether the cards split into runs of `size` numbers in a row."""
    left = Counter(cards)
    for card in sorted(left):
        starts = left[card]  # nothing smaller is left, so each starts a run
        if starts:
            for x in range(card, card + size):
                if left[x] < starts:
                    return False
                left[x] -= starts
    return True
```

> **More detail.**
>
> `best_sum` takes O(n) time and O(1) space, as the round trip does. `can_group` takes O(n log n) for
> the sort. The runs only take O(n), as each card is used up once.

## Common mistakes

![With only negative numbers, a best that starts at 0 is never beaten](visuals/greedy-best-at-zero.json)

- Trying every start of a round trip after a failure. That is O(n²), and one walk is enough.
- Not checking first that the fuel is enough for the whole round. Else the start means nothing.
- Testing a rule only on the examples of the problem.
