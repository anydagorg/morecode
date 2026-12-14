+++
title = "Monotonic stack"
topics = ["Stack"]
order = 2
problems = ["daily-temperatures", "car-fleet", "largest-rectangle-in-histogram"]
+++

Each item waits on a stack for the first larger one that comes after it. When that one arrives, it
settles every smaller item on the top, and then waits itself.

![Finding how many days each day waits for a warmer one](visuals/next-warmer.json)

What waits never rises: a larger item would have settled the smaller ones below it. *Monotonic*
means just that, always going one way. So as soon as the top is not smaller than the new item,
nothing below it is either, and you can stop looking.

## The example in code

```python example
def days_until_warmer(temps: list[int]) -> list[int]:
    """For each day, how many days later it is warmer, or 0."""
    days = [0] * len(temps)
    waiting = []  # the days without a warmer one so far
    for i, x in enumerate(temps):
        while waiting and temps[waiting[-1]] < x:
            day = waiting.pop()
            days[day] = i - day
        waiting.append(i)
    return days


days_until_warmer([22, 19, 15, 20, 17, 25, 24])  # [5, 2, 1, 2, 1, 0, 0]
```

## Use it when

- For every item you need the **next** larger or smaller one, or the one before.
- You ask how far something reaches until a lower or a higher one stops it.

For the largest value in every window of `k`, use a
[window with a deque](wiki:window-with-a-deque). For only the largest value of all, `max` is enough.

## How far does a bar reach?

![The rectangle as tall as one bar, between the first lower bars on its two sides](visuals/widest-at-a-height.json)

One pass finds both ends. The bar that takes an item off the stack is the first lower one after it.
What lies under an item on the stack is the first lower one before it.

## Template

```python
def lower_around(nums: list[int]) -> tuple[list[int], list[int]]:
    """For each place, where the nearest lower value before it is, and after it."""
    before = [-1] * len(nums)  # -1: there is none
    after = [len(nums)] * len(nums)  # one past the end: there is none
    waiting = []  # places, their values rising
    for i, x in enumerate(nums):
        while waiting and nums[waiting[-1]] >= x:
            after[waiting.pop()] = i
        if waiting:
            before[i] = waiting[-1]
        waiting.append(i)
    return before, after


def largest_rectangle(heights: list[int]) -> int:
    before, after = lower_around(heights)
    return max(h * (b - a - 1) for h, a, b in zip(heights, before, after))
```

The bars of the drawing:

```python example
largest_rectangle([1, 5, 4, 7, 6, 2])  # 16: four bars, 4 tall
```

With `>=`, the first of two equal bars stops at the second and comes out too narrow. The last of
them still gets the full width, so the largest rectangle is right.

In *Car Fleet*, go from the car nearest the finish to the last. A car that alone would need no more
time than the fleet ahead catches up with it. Only a car that needs **more** starts a new fleet, so
the times you keep always rise, and their number is the answer.

## Cost

**O(n) time.** One item may settle many, but each goes on the stack once and comes off at most once.
O(n) space, when nothing is settled until the end.

## Common mistakes

- Keeping values when you need distances. Keep places: the value is `nums[i]`.
- Forgetting what still waits at the end. In the animation, two days keep their 0.
- `<` in place of `<=`, or the other way round. Decide what an equal value does: an equally warm
  day is not warmer.
- `if` where you need `while`. One warm day can settle many.
