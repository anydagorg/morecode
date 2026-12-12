+++
title = "Arrays and hashing"
topics = ["Arrays & Hashing"]
overview = "A key goes straight to its cell"
problems = [
  "contains-duplicate",
  "valid-anagram",
  "two-sum",
  "group-anagrams",
  "top-k-frequent-elements",
  "sort-colors",
  "product-of-array-except-self",
  "valid-sudoku",
  "encode-and-decode-strings",
  "longest-consecutive-sequence",
]
+++

Trade memory for time: keep what you have seen in a `set` or a `dict`, so that "have I met this
before?" costs one lookup instead of another pass over the list.

## Signals

- You are about to compare every element with every other one.
- The statement talks about duplicates, counts, frequencies, anagrams or pairs.
- Items that "belong together" need grouping: find a key that is equal exactly when they do.
- Each answer depends on everything before (or after) a position: build prefix sums or products.

## Template

```python
from collections import Counter, defaultdict


def first_pair(nums: list[int], target: int) -> tuple[int, int] | None:
    seen: dict[int, int] = {}  # value -> index
    for i, x in enumerate(nums):
        if target - x in seen:
            return seen[target - x], i
        seen[x] = i
    return None


def group_by(items: list[str], key) -> list[list[str]]:
    groups: defaultdict = defaultdict(list)
    for item in items:
        groups[key(item)].append(item)
    return list(groups.values())


def most_common_values(nums: list[int], k: int) -> list[int]:
    return [value for value, _ in Counter(nums).most_common(k)]


def prefix_sums(nums: list[int]) -> list[int]:
    totals = [0]
    for x in nums:
        totals.append(totals[-1] + x)
    return totals  # sum(nums[i:j]) == totals[j] - totals[i]
```

## Cost

One pass with average O(1) lookups: **O(n) time, O(n) space**. Grouping adds the cost of building
each key (O(k log k) when you sort a word of length k). See [Big-O](wiki:big-o#dict-and-set).

## Common mistakes

- Storing an element before looking for its partner, so it pairs with itself.
- Using a list as a key: use a `tuple` or a string.
- `x in some_list` inside a loop, which brings back the O(n²) you were avoiding.
- `[[0] * 3] * 3` makes three references to one row.

If the input is already sorted and memory matters, try [two pointers](wiki:two-pointers).
