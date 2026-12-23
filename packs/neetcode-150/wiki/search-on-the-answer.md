+++
title = "Search on the answer"
topics = ["Binary Search"]
order = 3
problems = ["koko-eating-bananas", "median-of-two-sorted-arrays"]
+++

Sometimes there is no list to search. But you can guess an answer, and check whether it is enough.
If a larger one is never worse, halve the range of guesses.

![Finding the slowest speed that finishes three piles in 6 hours](visuals/slowest-speed.json)

## Why you can halve the guesses

![Answers that switch once, and answers that go back and forth](visuals/search-one-switch.json)

It is the same [boundary](wiki:find-a-boundary) as in a list: "too slow" up to some speed, and
"enough" from there on. That takes **O(log m) checks**, where m is the number of guesses, times the
cost of one check.

## Use it when

- You want the **smallest** speed, size or number of days that is enough, or the **largest** that fits.
- Working out the answer is hard, but checking one guess is easy.
- Making the guess larger can only help.

> **More detail.**
>
> Say that last sentence about your problem before you start. If it is not true, the search throws
> away the wrong half.
>
> For piles, one check goes over all n of them, so the time is O(n log m).

## Template

```python
def smallest_enough(low: int, high: int, enough) -> int:
    """The smallest number that is enough. `high` is known to be."""
    while low < high:
        guess = (low + high) // 2
        if enough(guess):
            high = guess
        else:
            low = guess + 1
    return low


def median(a: list[int], b: list[int]) -> float:
    """The middle value of two sorted lists together, without joining them."""
    if len(a) > len(b):
        a, b = b, a
    half = (len(a) + len(b)) // 2
    i = smallest_enough(0, len(a), lambda i: a[i] >= b[half - i - 1])
    j = half - i
    after = min(a[i : i + 1] + b[j : j + 1])  # a part may be empty
    if (len(a) + len(b)) % 2:
        return after
    before = max(a[max(i - 1, 0) : i] + b[max(j - 1, 0) : j])
    return (before + after) / 2
```

The three piles of the animation, and the median of two short lists:

```python example
def hours(speed: int) -> int:
    """For the three piles. A part of an hour counts as a whole one."""
    return sum(-(-pile // speed) for pile in [5, 8, 3])


smallest_enough(1, 8, lambda speed: hours(speed) <= 6)  # 3
median([1, 4], [2, 3, 5])  # 3
```

> **More detail.**
>
> `median` guesses how many numbers of `a` are in the smaller half of all of them. The rest of that
> half comes from `b`.
>
> The guess is enough when the next number of `a` is not smaller than the last one taken from `b`.
> Then the two numbers beside the cut give the median.
>
> `median` checks in O(1) and guesses in the shorter list, so it takes O(log(min(a, b))).

## Common mistakes

![A pile of 5 at speed 3, with the hours rounded down and rounded up](visuals/search-round-up.json)

- A range without the answer in it. Ask what the smallest and the largest answer can be.
- `<` where exactly enough is enough. In the animation, speed 3 takes just the 6 hours there are.
- Trying the guesses one by one. With piles of a billion, that is a billion checks and not 30.

> **More detail.**
>
> For the range of the piles: a speed of 0 never finishes, and the size of the largest pile is always
> enough.
>
> To round up, write `(pile + speed - 1) // speed`.
