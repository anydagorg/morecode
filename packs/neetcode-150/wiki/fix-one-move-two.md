+++
title = "Fix one, move two"
topics = ["Two Pointers"]
order = 3
problems = ["3sum"]
+++

With three numbers to find, hold one of them. What remains is a pair with a known sum, and you can
find that [from both ends](wiki:from-both-ends).

![Finding every three numbers that add up to 0 in a sorted list](visuals/three-that-add-up.json)

## Why it looks only after

![One triple, found from each of its numbers or only from the first](visuals/pointers-only-after.json)

A triple has one number that comes first in the list, and it is found when that one is held. Each
number you hold costs one walk of O(n), so all of them take **O(n²) time**.

> **More detail.**
>
> Sorting is O(n log n), which is less. Trying every triple takes O(n³). For 3,000 numbers that is
> 4.5 billion triples.

## Use it when

- The question asks for three numbers with a given sum, or the sum nearest to a target.
- Each triple counts once, however often its numbers occur.
- You may sort the list. Then equal numbers are neighbours, so they are easy to skip.

> **More detail.**
>
> If the answer is made of places, sorting loses them. For two numbers in a list that is not sorted,
> [look up](wiki:look-up-what-you-need) the partner.

## Template

Here the search for a pair stands by itself, for any target.

```python
def pairs(nums: list[int], start: int, target: int):
    """Each two values from `start` on that add up to `target`, once. `nums` is sorted."""
    left, right = start, len(nums) - 1
    while left < right:
        total = nums[left] + nums[right]
        if total < target:
            left += 1
        elif total > target:
            right -= 1
        else:
            yield nums[left], nums[right]
            left += 1
            while left < right and nums[left] == nums[left - 1]:
                left += 1  # an equal number gives the same pair


def triples(nums: list[int], target: int) -> list[list[int]]:
    """Every three values that add up to `target`, once."""
    nums = sorted(nums)
    found = []
    for i, x in enumerate(nums):
        if i > 0 and x == nums[i - 1]:
            continue  # an equal number gives the same triples
        for a, b in pairs(nums, i + 1, target - x):
            found.append([x, a, b])
    return found
```

The numbers of the animation:

```python example
triples([2, -4, -1, 5, -4, -1], 0)  # [[-4, -1, 5], [-1, -1, 2]]
```

For four numbers, put one more loop around it. Each number you hold costs a factor of n.

## Common mistakes

![The first of two equal numbers, skipped or held](visuals/pointers-equal-to-next.json)

- Removing repeats with a `set` at the start. A triple may hold equal numbers.
- Starting `left` at 0. It must start at `i + 1`, or a number is used twice.
- Stopping after the first pair. One number can be in several triples.
