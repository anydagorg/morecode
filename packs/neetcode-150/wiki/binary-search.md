+++
title = "Binary search"
topics = ["Binary Search"]
overview = "Half is thrown away each time"
problems = [
  "binary-search",
  "search-a-2d-matrix",
  "koko-eating-bananas",
  "find-minimum-in-rotated-sorted-array",
  "search-in-rotated-sorted-array",
  "time-based-key-value-store",
  "median-of-two-sorted-arrays",
]
+++

Ask one question in the middle, and throw away the half that can't hold the answer. Then do the same
with the half that is left.

![Three searches that all look for the first yes after a row of no](visuals/three-rows-of-questions.json)

## What does your problem ask?

- Where a value is in a sorted list, or where it would go:
  [Find a boundary](wiki:find-a-boundary)
- The same in a list that was sorted, and then cut and swapped:
  [Rotated arrays](wiki:rotated-arrays)
- The smallest number that is enough, or the largest that still fits:
  [Search on the answer](wiki:search-on-the-answer)

## Why it is fast

Every question halves what is left. A million items are down to one after 20 questions, and a
billion after 30: **O(log n) time, O(1) space**.

## Three steps, every time

Most mistakes are one place too far or too short. They go away when you say what `low` and `high`
mean, and keep it true:

1. **The range.** The answer is always between `low` and `high`, both included. Check that this is
   true at the start. Can the answer be past the end?
2. **The question.** A yes or a no in the middle must say on which side the answer is.
3. **The cut.** If the middle can still be the answer, keep it. If not, go past it. Each cut must
   make the range smaller, or the loop never ends.

One loop does the three searches of the drawing. Only the question changes:

```python example
def first_yes(items: list[int], question) -> int:
    """The first item that gets a yes. There must be one."""
    low, high = 0, len(items) - 1  # 1. the answer is between them
    while low < high:
        middle = (low + high) // 2
        if question(items[middle]):  # 2. not after the middle
            high = middle  # 3. keep it: it may be the first yes
        else:
            low = middle + 1  # go past it
    return items[low]


def hours(speed: int) -> int:
    return sum(-(-pile // speed) for pile in [5, 8, 3])  # rounded up


first_yes([2, 4, 5, 8, 9], lambda x: x >= 5)  # 5
first_yes([6, 8, 9, 1, 3], lambda x: x <= 3)  # 1: the smallest
first_yes([1, 2, 3, 4, 5], lambda speed: hours(speed) <= 6)  # 3
```

## When it does not work

It needs a question that is no up to some place and yes from there on. In a list without any order,
a look at the middle says nothing about the two sides.

Sorting only to search once costs O(n log n), more than going over the list. To ask many times
whether a value is there, use a [set](wiki:look-up-what-you-need).
