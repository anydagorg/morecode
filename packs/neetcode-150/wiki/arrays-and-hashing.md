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

![Looking for a repeat by comparing every pair, and by remembering what came before](visuals/every-pair.json)

## What does your problem ask?

- Whether something came by before, or where the partner of an item is:
  [Look up what you need](wiki:look-up-what-you-need)
- How often things occur, or which of them belong together:
  [Counting and grouping](wiki:counting-and-grouping)
- The sum or the product of everything before a place, or of a stretch:
  [Prefix sums](wiki:prefix-sums)

## In the code

A `set` is a dictionary with only the keys. It finds the repeat of the drawing in one pass:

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

## Why it is fast

`x in nums` goes over a list item by item, so it is O(n). A `set` and a `dict` work out from the key
where it would be kept, and look only there. That takes O(1) on average, however many keys there
are. One pass with a lookup for each item is then **O(n) time**.

The price is memory: O(n) space for what you keep. See [Big-O at a glance](wiki:big-o#dict-and-set).

## What can be a key

A key must be something that can't change: a number, a string, or a `tuple` of those. A list can't
be one, so write `tuple(row)`. A tuple also joins several facts into one key, such as `(row,
digit)`.

## When it does not work

A dictionary only finds what is **equal** to the key. It can't find the nearest value, or the next
larger one. For those you need an order: [binary search](wiki:binary-search) in a sorted list, or a
[monotonic stack](wiki:monotonic-stack).

When the list is sorted already, [two pointers](wiki:two-pointers) find a pair with no extra memory.
Sorting it yourself is O(n log n), and the items lose their old places.
