+++
title = "Subsets"
topics = ["Backtracking"]
order = 1
problems = [
  "subsets",
  "combination-sum",
  "subsets-ii",
  "combination-sum-ii",
  "palindrome-partitioning",
]
+++

Pick items from left to right. After choosing one, only those behind it may follow, so each group
is found in one order only.

![Finding the subsets of 1, 2 and 2, each of them once](visuals/subsets-with-repeats.json)

The number `start` carries that rule: it says where the items begin that may still be chosen. Equal
items need one rule more. Sort, so that they are neighbours, and at each place in the answer try only
the first of them.

## The example in code

This shorter form gives the subsets back instead of sharing one partial answer:

```python example
def subsets(nums: list[int], start: int = 0) -> list[list[int]]:
    """The subsets of a sorted list from `start` on, each once."""
    found = [[]]  # take nothing more
    for i in range(start, len(nums)):
        if i > start and nums[i] == nums[i - 1]:
            continue  # the same choice at the same place
        found += [[nums[i], *rest] for rest in subsets(nums, i + 1)]
    return found


subsets([1, 2, 2])  # [[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]
```

## Use it when

- You must list every subset, or every group that reaches a total.
- The order in a group does not matter: `[1, 2]` and `[2, 1]` are one answer.
- A text is cut into pieces. A cut after each letter is taken or not, so this is a subset too.

If the order matters, see [Permutations](wiki:permutations). If you only need to know whether a total
can be reached, or in how many ways, don't list the groups: see [Take or skip](wiki:take-or-skip).

## Template

The animation lists all subsets. Here only the groups with a given total are kept, and the same idea
chooses where to cut a text.

```python
def groups(items: list[int], total: int, reuse: bool = False) -> list[list[int]]:
    """Every group of `items` that adds up to `total`, each group once."""
    items = sorted(items)
    found, chosen = [], []

    def explore(start: int, left: int) -> None:
        if left == 0:
            found.append(chosen.copy())
            return
        for i in range(start, len(items)):
            if items[i] > left:
                break  # sorted, so the others are too large as well
            if i > start and items[i] == items[i - 1]:
                continue  # the same choice at the same place
            chosen.append(items[i])
            explore(i if reuse else i + 1, left - items[i])
            chosen.pop()

    explore(0, total)
    return found


def cuts(text: str, is_good) -> list[list[str]]:
    """Every way to cut `text` into pieces that are all good."""
    found, pieces = [], []

    def explore(start: int) -> None:
        if start == len(text):
            found.append(pieces.copy())
            return
        for end in range(start + 1, len(text) + 1):
            if is_good(text[start:end]):
                pieces.append(text[start:end])
                explore(end)
                pieces.pop()

    explore(0)
    return found
```

With `i` in place of `i + 1`, an item may be taken again. The `break` needs numbers above 0: a
negative one could bring the sum back down.

## Cost

**O(n × 2ⁿ) time** for all subsets of n items: each is in or out, and copying one takes up to n steps.
Space is O(n) for the partial answer, besides the result.

## Common mistakes

- `found.append(chosen)` with no copy. Every answer is then the same list, and it ends up empty.
- `i > 0` where you need `i > start`. That forbids `[2, 2]` altogether, though it is an answer in the
  animation.
- Passing `start + 1` on, not `i + 1`. Items are then taken twice.
- Removing repeats at the end with a set. It is correct, but all the work has been done by then.
