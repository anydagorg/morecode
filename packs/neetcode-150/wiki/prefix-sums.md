+++
title = "Prefix sums"
topics = ["Arrays & Hashing"]
order = 3
problems = ["product-of-array-except-self", "maximum-subarray", "trapping-rain-water"]
+++

Keep the total of everything up to each place. The sum of any stretch is then one total minus an
earlier one.

![The sum of a stretch as the difference of two totals](visuals/running-totals.json)

## Why one subtraction is enough

![The numbers in the total at the end of a stretch, and in the total before it](visuals/arrays-shared-start.json)

The totals take **O(n) time** to build. After that the sum of each stretch takes O(1), however long
it is. They need O(n) space, or O(1) when only the last total is needed.

## Search for a sum

Turn it around. A stretch that ends here adds up to `k` when an earlier total is exactly `k` smaller
than the one you have now.

![Counting the stretches that add up to 5 in a list with negative numbers](visuals/stretches-with-sum.json)

So keep the totals you have seen in a dictionary, with how often each occurred:

```python example
from collections import Counter


def count_stretches(nums: list[int], k: int) -> int:
    """How many stretches add up to `k`."""
    seen = Counter()  # how often each earlier total occurred
    total = found = 0
    for x in nums:
        seen[total] += 1  # the first one is 0: nothing added yet
        total += x
        found += seen[total - k]
    return found


count_stretches([2, 3, -1, 1, 5, -3], 5)  # 5
```

## Use it when

- You need the sums of many stretches of one list.
- You look for a stretch with a given sum, and there may be **negative** numbers.
- Each answer depends on everything before a place, or on everything after it.

> **More detail.**
>
> When no number is negative and you want the longest or the shortest stretch, a
> [variable window](wiki:variable-window) does it without the extra memory.

## Template

```python
def prefix_sums(nums: list[int]) -> list[int]:
    """totals[i] is the sum of the first i numbers."""
    totals = [0]
    for x in nums:
        totals.append(totals[-1] + x)
    return totals  # sum(nums[i:j]) == totals[j] - totals[i]


def largest_sum(nums: list[int]) -> int:
    """The largest sum of a stretch of at least one number."""
    best = float("-inf")
    lowest = 0  # the smallest total so far
    for total in prefix_sums(nums)[1:]:
        best = max(best, total - lowest)
        lowest = min(lowest, total)
    return best


def product_of_others(nums: list[int]) -> list[int]:
    """For each place, the product of all the other numbers."""
    answer = []
    before = 1
    for x in nums:
        answer.append(before)
        before *= x
    after = 1
    for i in reversed(range(len(nums))):
        answer[i] *= after
        after *= nums[i]
    return answer
```

The stretch in the first drawing is 6, 2 and 5:

```python example
totals = prefix_sums([4, 1, 6, 2, 5, 3])
totals[5] - totals[2]  # 13: 18 - 5
```

> **More detail.**
>
> It works for more than sums. `product_of_others` keeps a product from each side.
>
> In *Trapping Rain Water*, keep the **highest** wall from each side: the water above a place reaches
> the lower of the two.

## Common mistakes

![Looking for a total of 0, without it and with it in front](visuals/arrays-first-zero.json)

- Being one off. With the 0 in front, `totals[j]` holds the first `j` numbers, without `nums[j]`.
- Dividing the product of everything by each number. One 0 in the list breaks it.
- Keeping the new total before you look. With `k = 0` it would find itself.
