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

A greedy rule needs a reason, not only a good feeling. Here is one with such a reason: when the tank
runs dry, drop every start up to here, not only the one you tried.

![Finding the start of a round trip that never runs out of fuel](visuals/running-dry.json)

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
   "Start where you gain most" sounds good, and fails in the animation.
2. **What would another answer lose by doing as I do?** Take any best answer and change it to make
   your choice. If it never gets worse, the choice is safe.

The second one takes three shapes:

- **Nothing is lost.** A past with a sum below 0 only drags down what comes next, so drop it.
- **Nobody else can do it.** The smallest card can't be in the middle of a run. It has to start one.
- **It does no harm.** To reach `[5, 4, 6]` by taking the largest of each place, use every triplet
  that is nowhere too large. One more of them never spoils anything.

## Use it when

- You can finish the sentence "this is safe because…".
- You can't: then compare the choices with [dynamic programming](wiki:1-d-dynamic-programming).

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

## Cost

`best_sum` and the round trip: **O(n) time**, O(1) space. `can_group`: O(n log n) for the sort. The
runs only take O(n), as each card is used up once.

## Common mistakes

- Starting `best` at 0. When all numbers are negative, the answer is negative too.
- Trying every start of a round trip after a failure. That is O(n²), and the animation shows why it
  is not needed.
- Not checking first that the fuel is enough for the whole round. Without that, the start you find
  means nothing.
- Testing a rule only on the examples of the problem.
