+++
title = "Permutations"
topics = ["Backtracking"]
order = 2
problems = ["permutations", "letter-combinations-of-a-phone-number"]
+++

Fill the places of the answer one by one. For each place try everything that is allowed there, and
go on to the next place.

![Finding every order of a, b and c](visuals/all-orders.json)

A *permutation* is one order of all the items. Unlike in a subset, an earlier item may come later, so
there is no `start`. What is needed instead is a set of the items in use.

## Use it when

- "Every order", "every arrangement", "every schedule" of a few items.
- Every way to give each place one item, from its own list: the letters behind each key, the digits of
  a lock. Nothing is used up then, so no set is needed.

If the order does not matter, see [Subsets](wiki:subsets). Without that, the same group comes out in
every one of its orders.

## Template

```python
def orders(items: list) -> list[list]:
    """Every order of `items`, which are all different."""
    found, chosen, used = [], [], set()

    def explore() -> None:
        if len(chosen) == len(items):
            found.append(chosen.copy())
            return
        for x in items:
            if x in used:
                continue
            chosen.append(x)
            used.add(x)
            explore()
            chosen.pop()  # undo both
            used.remove(x)

    explore()
    return found


def one_of_each(places: list[str]) -> list[str]:
    """Every text with one letter from each of `places`."""
    found = [""]
    for letters in places:
        found = [text + letter for text in found for letter in letters]
    return found
```

The three letters of the animation:

```python example
["".join(order) for order in orders(["a", "b", "c"])]
# ["abc", "acb", "bac", "bca", "cab", "cba"]
```

`one_of_each` fills one place in **all** answers at a time, so there is nothing to undo. It works
because every partial answer becomes a full one. When some are dead ends, go deep first: it keeps
only one partial answer in memory.

Python has both functions built in, as `itertools.permutations` and `itertools.product`.

## Cost

**O(n × n!) time** for all orders of n items. That is about 36 million steps for n = 10, so expect a
small n. Space is O(n) besides the result. One item from each of n lists of m gives mⁿ answers.

## Common mistakes

- Undoing only one of the two. `chosen` and `used` must always say the same.
- `x in chosen` without a set. It is correct, but it looks through the list each time.
- Equal items. `used` then has to hold **places**, not values, and equal items are sorted and skipped
  as in [Subsets](wiki:subsets).
- The empty input. There is one order of nothing, but a problem may want no answer at all: read what
  it says.
