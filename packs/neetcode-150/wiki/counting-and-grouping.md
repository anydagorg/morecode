+++
title = "Counting and grouping"
topics = ["Arrays & Hashing"]
order = 2
problems = [
  "valid-anagram",
  "group-anagrams",
  "top-k-frequent-elements",
  "sort-colors",
  "encode-and-decode-strings",
]
+++

Give every item a key, and keep something for each key: how many there were, or the list of them.
Items with the same key come together by themselves.

![Putting words with the same letters together, by a key made of the sorted letters](visuals/group-by-key.json)

## Why they come together

![Three different words, and their sorted letters: two of them are equal](visuals/arrays-same-key.json)

A key must be equal for two items **exactly** when they belong together. Then no two items are ever
compared: one pass is enough, in **O(n) time and space**.

> **More detail.**
>
> The work is in choosing the key. The sorted letters are a good one here. The length of the word is
> not: `pot` and `arm` both have three letters.
>
> O(n) is for counting. Grouping adds the cost of the keys: sorting a word of length m takes
> O(m log m).

## Use it when

- The question says "how often", "most frequent", "the same letters" or "grouped by".
- The order of the items makes no difference, only how many there are of each.
- Equal counts settle it: two words are anagrams when `Counter(a) == Counter(b)`.

> **More detail.**
>
> When it is enough to know that something was there, [look it up](wiki:look-up-what-you-need) in a
> set. For the counts in a moving window, see [Fixed window](wiki:fixed-window).

## Sorting without comparing

A count is never larger than the number of items. So it can be a place in a list.

![Counting numbers, then putting each in the box of its count](visuals/count-then-place.json)

The boxes save the O(n log n) of sorting by count.

## Template

```python
from collections import Counter, defaultdict


def group_by(items, key) -> list[list]:
    """The items with an equal key together."""
    groups = defaultdict(list)  # a new key starts with an empty list
    for item in items:
        groups[key(item)].append(item)
    return list(groups.values())


def most_frequent(items, k: int) -> list:
    """The `k` items that occur most often."""
    boxes = [[] for _ in range(len(items) + 1)]  # boxes[n]: those that occur n times
    for item, times in Counter(items).items():
        boxes[times].append(item)
    return [item for box in reversed(boxes) for item in box][:k]


def in_order(items, values) -> list:
    """The items sorted, when there are only a few `values`, given in order."""
    count = Counter(items)
    return [value for value in values for _ in range(count[value])]
```

The words and the numbers of the animation and of the boxes:

```python example
words = ["pot", "arm", "top", "tap", "ram", "opt"]
group_by(words, lambda word: "".join(sorted(word)))
# [["pot", "top", "opt"], ["arm", "ram"], ["tap"]]

most_frequent([7, 3, 7, 5, 3, 7], 2)  # [7, 3]
```

> **More detail.**
>
> A count also says where something **ends**. To join words into one text and split them again,
> write each length in front: `3#dog5#sheep`.
>
> The reader takes the digits up to the `#`, then that many letters. Whatever the words hold, even a
> `#`, it is never read as a length.

## Common mistakes

![Four words by the set of their letters, and by their sorted letters](visuals/arrays-set-as-key.json)

- A list as a key. Use a `tuple`, or a string.
- `[[]] * n` for the boxes. That is one list, `n` times over.
- Joining words with a separator that may be in a word.
