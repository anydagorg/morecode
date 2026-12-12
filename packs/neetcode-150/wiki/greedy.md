+++
title = "Greedy"
topics = ["Greedy"]
overview = "Take the best one now"
problems = [
  "maximum-subarray",
  "jump-game",
  "jump-game-ii",
  "gas-station",
  "hand-of-straights",
  "merge-triplets-to-form-target-triplet",
  "partition-labels",
  "valid-parenthesis-string",
]
+++

Take the choice that looks best now and never revisit it. It is only right when you can argue that
some best answer makes that choice too.

## Signals

- One pass keeping a single fact (the furthest reach, the running total) seems to be enough.
- Sorting by some key makes the next choice obvious.
- Swapping your choice into any other answer would not make that answer worse.

Look for a counterexample first. If you find one, use
[dynamic programming](wiki:1-d-dynamic-programming).

## Template

```python
def furthest_reach(jumps: list[int]) -> bool:
    reach = 0
    for i, jump in enumerate(jumps):
        if i > reach:
            return False
        reach = max(reach, i + jump)
    return True


def best_run(nums: list[int]) -> int:
    best, current = nums[0], 0
    for x in nums:
        current = max(current, 0) + x  # a negative past is not worth keeping
        best = max(best, current)
    return best
```

Other shapes: end a block when you pass the last place any of its members appears; when a symbol
may mean several things, track the lowest and highest possible state instead of every one.

## Cost

Usually **O(n) time, O(1) space**, or O(n log n) when you sort first.

## Common mistakes

- Trusting a rule because it works on the examples.
- Sorting by the wrong key (start instead of end).
- Starting a maximum at 0 when every value can be negative.
- Ties: say which of two equal choices to take, and why it does not matter if it does not.

Scheduling by end time is covered in [intervals](wiki:intervals).
