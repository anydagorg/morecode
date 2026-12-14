+++
title = "From both ends"
topics = ["Two Pointers"]
order = 1
problems = [
  "valid-palindrome",
  "two-sum-ii-input-array-is-sorted",
  "container-with-most-water",
  "trapping-rain-water",
]
+++

Start with the first and the last item. Look at the two, decide which one can't be of use any more,
and move past it.

![Finding two numbers that add up to 10 in a sorted list, from both ends](visuals/both-ends.json)

The right one to move is the one that is **finished**. When the sum is too large, `right` was tried
with the smallest number left, the best it could hope for. Nothing can save it, so it goes. `left`
may still find a partner, so it has to stay.

## The example in code

```python example
def pair_with_sum(nums: list[int], target: int) -> tuple | None:
    """The places of two numbers of a sorted list with this sum."""
    left, right = 0, len(nums) - 1
    while left < right:
        total = nums[left] + nums[right]
        if total == target:
            return left, right
        if total < target:
            left += 1  # too small even with the largest one left
        else:
            right -= 1  # too large even with the smallest one left
    return None


pair_with_sum([1, 3, 4, 6, 8, 11], 10)  # (2, 3): 4 + 6
```

## Use it when

- The list is sorted, and you look for a pair with a given sum, or one close to it.
- You want the best two places, and the weaker of the two decides, as with two walls.
- The two ends belong together, as in a palindrome. Compare them, and stop at the first difference.

In a list that is not sorted, [look up](wiki:look-up-what-you-need) the partner. For three numbers,
[fix one, move two](wiki:fix-one-move-two).

## Template

The same question, "which one is finished?", with walls:

```python
def most_water(walls: list[int]) -> int:
    """The most water between two walls."""
    left, right = 0, len(walls) - 1
    best = 0
    while left < right:
        best = max(best, min(walls[left], walls[right]) * (right - left))
        if walls[left] < walls[right]:
            left += 1  # the lower wall is finished
        else:
            right -= 1
    return best


def trapped(walls: list[int]) -> int:
    """The water that stays above all the walls after rain."""
    left, right = 0, len(walls) - 1
    high_left = high_right = water = 0  # the highest wall seen from each side
    while left <= right:
        high_left = max(high_left, walls[left])
        high_right = max(high_right, walls[right])
        if high_left < high_right:
            water += high_left - walls[left]
            left += 1
        else:
            water += high_right - walls[right]
            right -= 1
    return water
```

In `most_water`, the lower wall sets the height. Any other partner it has left is nearer, so the
water gets narrower and never higher. That wall has done its best.

In `trapped`, the water above a place reaches the lower of the highest walls on its two sides. If
`high_left` is the lower one, it decides, whatever is still unseen in the middle.

## Cost

**O(n) time, O(1) space.** Every step moves one pointer, and they never turn back.

## Common mistakes

- `left <= right` when you need two different items. An item would be its own partner.
- Moving the higher wall, or both. The lower one keeps the water low, so nothing can get better.
- Comparing letters in a palindrome before skipping spaces and commas, or `A` with `a`.
- Sorting first when the answer is a pair of old places.
