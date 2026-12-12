+++
title = "Prefix sums"
topics = ["Arrays & Hashing"]
order = 3
problems = ["product-of-array-except-self", "maximum-subarray", "trapping-rain-water"]
+++

Keep the total of everything up to each place. The sum of any stretch is then one total minus an
earlier one.

![The sum of a stretch as the difference of two totals](visuals/running-totals.json)

Turn that around, and you can search for a sum. A stretch that ends here adds up to `k` when some
earlier total is exactly `k` smaller than the one you have now. So keep the totals you have seen in
a dictionary, with how often each occurred.

![Counting the stretches that add up to 5 in a list with negative numbers](visuals/stretches-with-sum.json)

## Use it when

- You need the sums of many stretches of one list.
- You look for a stretch with a given sum, and there may be **negative** numbers.
- Each answer depends on everything before a place, or on everything after it.

When no number is negative and you want the longest or the shortest stretch, a
[variable window](wiki:variable-window) does it without the extra memory.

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

It works for more than sums. `product_of_others` keeps a product from each side. In *Trapping Rain
Water*, keep the **highest** wall from each side: the water above a place reaches the lower of the
two.

## Cost

**O(n) time** to build the totals, then O(1) for the sum of each stretch. O(n) space, or O(1) when
only the last total is needed.

## Common mistakes

- Forgetting the total 0 before the first number. In the animation, the stretches that begin at the
  start would be missed.
- Being one off. With the 0 in front, `totals[j]` holds the first `j` numbers, without `nums[j]`.
- Dividing the product of everything by each number. One 0 in the list breaks it.
- Keeping the new total before you look. With `k = 0` it would find itself.
