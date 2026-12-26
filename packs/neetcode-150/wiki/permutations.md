+++
title = "Permutations"
topics = ["Backtracking"]
order = 2
problems = ["permutations", "letter-combinations-of-a-phone-number"]
+++

Fill the places of the answer one by one. For each place try everything that is allowed there, and
go on to the next place.

![Finding every order of a, b and c](visuals/all-orders.json)

A *permutation* is one order of all the items.

## Why there is no start

![The orders that begin with b, when only later items may follow and when any unused one may](visuals/backtrack-earlier-too.json)

In a [subset](wiki:subsets) only later items follow. Here an earlier one may come later, so keep a
set of the items in use instead.

All orders of n items take **O(n × n!) time**: about 36 million steps for n = 10, so expect a small
n. Space is O(n) besides the result.

## Use it when

- "Every order", "every arrangement", "every schedule" of a few items.
- Each place takes one item from its own list: the letters behind each key, the digits of a lock.
- The order matters: `ab` and `ba` are two answers.

> **More detail.**
>
> When each place has its own list, nothing is used up, so no set is needed. One item from each of n
> lists of m gives mⁿ answers.
>
> If the order does not matter, see [Subsets](wiki:subsets). Without that, the same group comes out
> in every one of its orders.

## Template

`orders` puts all items in every order. `one_of_each` takes one letter for each place.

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

> **More detail.**
>
> `one_of_each` fills one place in **all** answers at a time, so there is nothing to undo. It works
> because every partial answer becomes a full one.
>
> When some are dead ends, go deep first: it keeps only one partial answer in memory.
>
> Python has both functions built in, as `itertools.permutations` and `itertools.product`.

## Common mistakes

![Letters that are still in use after they were taken back, beside letters that are free](visuals/backtrack-undo-both.json)

`chosen` and `used` must always say the same.

- `x in chosen` without a set. It is correct, but it looks through the list each time.
- Equal items. Let `used` hold **places**, not values, then sort and skip as in [Subsets](wiki:subsets).
- The empty input. There is one order of nothing, but a problem may want no answer: read what it says.
