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

A list finds an item by its place. A dictionary finds it by its key: the key itself says where to
look. So "have I met this before?" takes one lookup, not a walk over the list.

## What does your problem ask?

![Three kinds of question about the same row](visuals/arrays-which-question.json)

- Whether something came by before, or where its partner is:
  [Look up what you need](wiki:look-up-what-you-need)
- How often things occur, or which of them belong together:
  [Counting and grouping](wiki:counting-and-grouping)
- The sum or the product of a stretch, or of everything before a place:
  [Prefix sums](wiki:prefix-sums)

## Why it is fast

![Looking for a repeat by comparing every pair, and by remembering what came before](visuals/every-pair.json)

One pass with a lookup for each item is **O(n) time**. The price is memory: O(n) space for what you
keep. A `set` is a dictionary with only the keys:

```python example
def first_repeat(nums: list[int]) -> int | None:
    """The first number that came by before."""
    seen = set()
    for x in nums:
        if x in seen:  # one question, however many are in it
            return x
        seen.add(x)
    return None


first_repeat([7, 3, 9, 5, 3])  # 3
```

> **More detail.**
>
> `x in nums` goes over a list item by item, so it is O(n). A `set` and a `dict` work out from the
> key where it would be kept, and look only there. That takes O(1) on average, however many keys
> there are. See [Big-O at a glance](wiki:big-o#dict-and-set).

## What can be a key

A key must be something that can't change: a number, a string, or a `tuple` of those. A list can't
be one, so write `tuple(row)`.

> **More detail.**
>
> A tuple also joins several facts into one key, such as `(row, digit)`.

## When it does not work

- A dictionary only finds what is **equal** to the key, not the nearest value or the next larger one.
- Those need an order: [binary search](wiki:binary-search) in a sorted list, or a
  [monotonic stack](wiki:monotonic-stack).

> **More detail.**
>
> When the list is sorted already, [two pointers](wiki:two-pointers) find a pair with no extra
> memory. Sorting it yourself is O(n log n), and the items lose their old places.
